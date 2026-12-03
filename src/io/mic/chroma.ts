import { fft, nextPow2 } from './fft';
import { freqToMidi } from './pitch';

export type Chroma = Float64Array;

export interface ChromaOptions {
  /** Thang của phổ: 'db' (AnalyserNode.getFloatFrequencyData) hoặc 'linear' (biên độ). Mặc định 'linear'. */
  scale?: 'linear' | 'db';
  /** Dải tần dùng để tính (Hz). Mặc định 60–5000. */
  minFreq?: number;
  maxFreq?: number;
  /** Độ lệch dây đàn so với A440 (cent). */
  tuningCents?: number;
  /** Bỏ các đỉnh yếu hơn đỉnh lớn nhất quá mức này (dB). Mặc định 50. */
  dynamicRangeDb?: number;
}

const EPS = 1e-12;

/** Phổ biên độ (cửa sổ Hann) của khung mẫu, độ dài fftSize/2. fftSize mặc định = lũy thừa 2 ≥ độ dài. */
export function magnitudeSpectrum(samples: ArrayLike<number>, fftSize?: number): Float64Array {
  const n = fftSize ?? nextPow2(samples.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const len = Math.min(n, samples.length);
  const offset = samples.length - len; // lấy phần mới nhất nếu dài hơn
  for (let i = 0; i < len; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (len - 1 || 1));
    re[i] = samples[offset + i]! * w;
  }
  fft(re, im);
  const half = n >> 1;
  const mag = new Float64Array(half);
  for (let k = 0; k < half; k++) mag[k] = Math.hypot(re[k]!, im[k]!);
  return mag;
}

/**
 * Chroma 12 cao độ (0 = C … 11 = B) từ phổ FFT, chuẩn hóa max = 1 (toàn 0 nếu không có tín hiệu).
 * Chỉ lấy các đỉnh phổ (cực đại cục bộ), nội suy tần số đỉnh bằng parabol trên log-biên độ, rồi
 * cộng vào pitch class gần nhất với trọng số cos² theo độ lệch cent (0 tại ±50 cent).
 *
 * @param spectrum biên độ theo bin, độ dài = fftSize/2 (vd. getFloatFrequencyData → scale 'db').
 */
export function chromaFromSpectrum(
  spectrum: ArrayLike<number>,
  sampleRate: number,
  fftSize: number,
  opts: ChromaOptions = {},
): Chroma {
  const minFreq = opts.minFreq ?? 60;
  const maxFreq = opts.maxFreq ?? 5000;
  const tuning = opts.tuningCents ?? 0;
  const range = opts.dynamicRangeDb ?? 50;
  const binHz = sampleRate / fftSize;
  const kLo = Math.max(1, Math.floor(minFreq / binHz));
  const kHi = Math.min(spectrum.length - 2, Math.ceil(maxFreq / binHz));
  const out = new Float64Array(12);
  if (kHi <= kLo) return out;

  // Log-biên độ (dB) cho dò đỉnh/nội suy; biên độ tuyến tính làm trọng số.
  const db = new Float64Array(spectrum.length);
  let maxDb = -Infinity;
  for (let k = 0; k < spectrum.length; k++) {
    const v = spectrum[k]!;
    const d = opts.scale === 'db' ? v : 20 * Math.log10(Math.abs(v) + EPS);
    db[k] = Number.isFinite(d) ? d : -400;
    if (k >= kLo && k <= kHi && db[k]! > maxDb) maxDb = db[k]!;
  }
  if (!Number.isFinite(maxDb)) return out;
  const floorDb = maxDb - range;

  for (let k = kLo; k <= kHi; k++) {
    const b = db[k]!;
    if (b < floorDb || b <= db[k - 1]! || b < db[k + 1]!) continue;
    const a = db[k - 1]!;
    const c = db[k + 1]!;
    const denom = a - 2 * b + c;
    const p = denom < 0 ? (0.5 * (a - c)) / denom : 0;
    const freq = (k + p) * binHz;
    if (freq < minFreq || freq > maxFreq) continue;
    const peakDb = b - 0.25 * (a - c) * p;
    const midi = freqToMidi(freq) - tuning / 100;
    const nearest = Math.round(midi);
    const dev = midi - nearest;
    const w = Math.cos(Math.PI * dev) ** 2;
    const pc = ((nearest % 12) + 12) % 12;
    out[pc] = out[pc]! + w * 10 ** (peakDb / 20);
  }
  let max = 0;
  for (const v of out) max = Math.max(max, v);
  if (max > 0) for (let i = 0; i < 12; i++) out[i] = out[i]! / max;
  return out;
}

export interface ChromaMatch {
  /** Điểm tổng 0..1 = cosine × coverage. */
  score: number;
  /** Cosine giữa chroma và mẫu nhị phân của hợp âm. */
  cosine: number;
  /** Tỉ lệ nốt mục tiêu "có mặt" (≥ presence × đỉnh chroma). */
  coverage: number;
}

export interface MatchChromaOptions {
  /** Ngưỡng có mặt của một pitch class so với đỉnh chroma. Mặc định 0.2. */
  presence?: number;
}

/** Như `matchChroma` nhưng trả cả thành phần (debug / hiển thị). */
export function matchChromaDetailed(
  chroma: ArrayLike<number>,
  targetPitchClasses: readonly number[],
  opts: MatchChromaOptions = {},
): ChromaMatch {
  const presence = opts.presence ?? 0.2;
  const target = new Set(targetPitchClasses.map((p) => ((Math.round(p) % 12) + 12) % 12));
  let norm = 0;
  let max = 0;
  for (let i = 0; i < 12; i++) {
    const v = Math.max(0, chroma[i] ?? 0);
    norm += v * v;
    max = Math.max(max, v);
  }
  if (target.size === 0 || norm === 0) return { score: 0, cosine: 0, coverage: 0 };
  let dot = 0;
  let cov = 0;
  for (const pc of target) {
    const v = Math.max(0, chroma[pc] ?? 0);
    dot += v;
    cov += Math.min(1, v / (presence * max));
  }
  const cosine = dot / (Math.sqrt(norm) * Math.sqrt(target.size));
  const coverage = cov / target.size;
  return { score: Math.max(0, Math.min(1, cosine * coverage)), cosine, coverage };
}

/**
 * Chấm "người dùng có đang bấm đúng hợp âm mục tiêu không": 0..1.
 * So khớp với mẫu (không nhận diện tự do). Gợi ý ngưỡng đạt ≈ 0.75 (cần thử với đàn thật).
 */
export function matchChroma(
  chroma: ArrayLike<number>,
  targetPitchClasses: readonly number[],
  opts?: MatchChromaOptions,
): number {
  return matchChromaDetailed(chroma, targetPitchClasses, opts).score;
}
