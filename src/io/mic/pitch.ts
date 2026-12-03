import { fft, nextPow2, rms } from './fft';

/** Kết quả phát hiện cao độ đơn âm. `clarity` = 1 − CMNDF tại chu kỳ chọn (1 = tuần hoàn hoàn hảo). */
export interface PitchResult {
  freq: number;
  clarity: number;
}

export interface PitchOptions {
  /** Tần số thấp nhất (Hz). Mặc định C2 ≈ 65.41 Hz. */
  minFreq?: number;
  /** Tần số cao nhất (Hz). Mặc định C7 ≈ 2093 Hz. */
  maxFreq?: number;
  /** Ngưỡng tuyệt đối của YIN trên CMNDF. Mặc định 0.15. */
  threshold?: number;
  /** Không có điểm nào dưới ngưỡng và cực tiểu toàn cục > giá trị này → null. Mặc định 0.5. */
  maxCmndf?: number;
  /** RMS tối thiểu; dưới mức này coi là im lặng → null. Mặc định 1e-4. */
  minRms?: number;
  /** Kiểm tra chu kỳ bội (2τ, 3τ) để tránh lỗi bắt nhầm hài âm (nhảy quãng tám lên). Mặc định true. */
  octaveCheck?: boolean;
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

/** C2 (MIDI 36). */
export const PITCH_MIN_FREQ = midiToFreq(36);
/** C7 (MIDI 96). */
export const PITCH_MAX_FREQ = midiToFreq(96);

/**
 * Hàm hiệu YIN d(τ), τ = 0..tauMax, tính bằng FFT (O(N log N)) thay vì vòng lặp kép.
 * d(τ) = Σ_{j<W} (x_j − x_{j+τ})², W = N − tauMax.
 */
function differenceFunction(x: Float64Array, tauMax: number): Float64Array {
  const n = x.length;
  const w = n - tauMax;
  const m = nextPow2(n + w);
  const aRe = new Float64Array(m);
  const aIm = new Float64Array(m);
  const bRe = new Float64Array(m);
  const bIm = new Float64Array(m);
  for (let i = 0; i < w; i++) aRe[i] = x[i]!;
  for (let i = 0; i < n; i++) bRe[i] = x[i]!;
  fft(aRe, aIm);
  fft(bRe, bIm);
  // conj(A)·B → tương quan chéo r(τ) = Σ_j a_j b_{j+τ}
  for (let k = 0; k < m; k++) {
    const ar = aRe[k]!;
    const ai = aIm[k]!;
    const br = bRe[k]!;
    const bi = bIm[k]!;
    aRe[k] = ar * br + ai * bi;
    aIm[k] = ar * bi - ai * br;
  }
  fft(aRe, aIm, true);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i]! + x[i]! * x[i]!;
  const e1 = prefix[w]!;
  const d = new Float64Array(tauMax + 1);
  for (let tau = 0; tau <= tauMax; tau++) {
    const e2 = prefix[tau + w]! - prefix[tau]!;
    d[tau] = Math.max(0, e1 + e2 - 2 * aRe[tau]!);
  }
  return d;
}

/** Hàm hiệu chuẩn hóa tích lũy (CMNDF) của YIN. */
function cmndf(d: Float64Array): Float64Array {
  const c = new Float64Array(d.length);
  c[0] = 1;
  let sum = 0;
  for (let tau = 1; tau < d.length; tau++) {
    sum += d[tau]!;
    c[tau] = sum > 0 ? (d[tau]! * tau) / sum : 1;
  }
  return c;
}

function localMinNear(c: Float64Array, center: number, radius: number, lo: number, hi: number) {
  let best = -1;
  let bestVal = Infinity;
  const a = Math.max(lo, center - radius);
  const b = Math.min(hi, center + radius);
  for (let t = a; t <= b; t++) {
    if (c[t]! < bestVal) {
      bestVal = c[t]!;
      best = t;
    }
  }
  return best;
}

/**
 * Phát hiện cao độ đơn âm kiểu YIN (de Cheveigné & Kawahara 2002) trên một khung mẫu.
 * Khung ~2048 mẫu @ 48 kHz đủ cho C2 (cần ≥ 2 chu kỳ). Trả null nếu im lặng / không tuần hoàn
 * / ngoài dải.
 */
export function detectPitch(
  buf: ArrayLike<number>,
  sampleRate: number,
  opts: PitchOptions = {},
): PitchResult | null {
  const minFreq = opts.minFreq ?? PITCH_MIN_FREQ;
  const maxFreq = opts.maxFreq ?? PITCH_MAX_FREQ;
  const threshold = opts.threshold ?? 0.15;
  const maxCmndf = opts.maxCmndf ?? 0.5;
  const minRms = opts.minRms ?? 1e-4;
  const n = buf.length;
  if (n < 64 || rms(buf) < minRms) return null;

  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  // +2: chừa chỗ cho nội suy parabol và tìm cực tiểu quanh τ lớn nhất.
  const tauMax = Math.min(Math.ceil(sampleRate / minFreq) + 2, Math.floor(n / 2));
  if (tauMax <= tauMin + 2) return null;

  // Bỏ thành phần DC.
  let mean = 0;
  for (let i = 0; i < n; i++) mean += buf[i]!;
  mean /= n;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = buf[i]! - mean;

  const c = cmndf(differenceFunction(x, tauMax));
  const last = tauMax - 1;

  // Bước 4 YIN: điểm đầu tiên dưới ngưỡng, rồi trượt xuống đáy của "thung lũng" đó.
  let tau = -1;
  for (let t = tauMin; t <= last; t++) {
    if (c[t]! < threshold) {
      while (t + 1 <= last && c[t + 1]! < c[t]!) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = Infinity;
    for (let t = tauMin; t <= last; t++) {
      if (c[t]! < best) {
        best = c[t]!;
        tau = t;
      }
    }
    if (tau < 0 || best > maxCmndf) return null;
  }

  // Chống lỗi quãng tám: hài âm bậc 2/3 mạnh có thể tạo thung lũng ở τ = T/2, T/3.
  // Nếu ở 2τ hoặc 3τ có thung lũng sâu hơn hẳn → τ thực ra là chu kỳ của một hài âm.
  if (opts.octaveCheck !== false && c[tau]! > 0.03) {
    let bestTau = tau;
    let bestVal = c[tau]!;
    for (const k of [2, 3]) {
      const center = tau * k;
      if (center > last) break;
      const t = localMinNear(c, center, Math.max(1, Math.round(center * 0.03)), tauMin, last);
      if (t >= 0 && c[t]! < c[tau]! * 0.5 && c[t]! < bestVal) {
        bestVal = c[t]!;
        bestTau = t;
      }
    }
    tau = bestTau;
  }

  // Nội suy parabol để có τ dưới mức mẫu.
  let refined = tau;
  if (tau > 0 && tau < c.length - 1) {
    const a = c[tau - 1]!;
    const b = c[tau]!;
    const d = c[tau + 1]!;
    const denom = a - 2 * b + d;
    if (denom > 0) refined = tau + (0.5 * (a - d)) / denom;
  }
  const freq = sampleRate / refined;
  if (freq < minFreq * 0.97 || freq > maxFreq * 1.03) return null;
  return { freq, clarity: Math.max(0, Math.min(1, 1 - c[tau]!)) };
}
