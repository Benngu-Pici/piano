import { freqToMidi } from './pitch';

/** Trung vị (mảng rỗng → NaN). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Phân vị q (0..1), nội suy tuyến tính. */
export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const pos = Math.max(0, Math.min(1, q)) * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

/** Đưa cent về khoảng [-50, 50). */
export function wrapCents(c: number): number {
  return ((((c + 50) % 100) + 100) % 100) - 50;
}

/** Độ lệch (cent) của tần số so với nốt gần nhất theo chuẩn A440. */
export function centsFromNearest(freq: number): number {
  const m = freqToMidi(freq);
  return (m - Math.round(m)) * 100;
}

/**
 * Ước lượng độ lệch dây đàn (cent) từ các tần số nghe được: trung vị độ lệch so với nốt gần nhất.
 * Xử lý vòng ±50 cent (đàn lệch ~ nửa cung): lấy tham chiếu bằng trung bình vòng tròn trước.
 * Trả null nếu ít hơn `minSamples` mẫu.
 */
export function estimateTuningCents(freqs: readonly number[], minSamples = 10): number | null {
  const cents = freqs.filter((f) => f > 0 && Number.isFinite(f)).map(centsFromNearest);
  if (cents.length < minSamples) return null;
  let sx = 0;
  let sy = 0;
  for (const c of cents) {
    const a = (c / 100) * 2 * Math.PI;
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  const ref = (Math.atan2(sy, sx) / (2 * Math.PI)) * 100;
  const dev = median(cents.map((c) => wrapCents(c - ref)));
  return Math.round(wrapCents(ref + dev) * 10) / 10;
}

/**
 * Ngưỡng nhiễu (RMS tuyến tính) từ các mức RMS đo khi im lặng: phân vị 90%
 * (bỏ qua vài tiếng động ngắn). Trả 0 nếu không có mẫu.
 */
export function estimateNoiseFloor(rmsValues: readonly number[]): number {
  const v = rmsValues.filter((x) => Number.isFinite(x) && x >= 0);
  return v.length ? quantile(v, 0.9) : 0;
}
