/**
 * Ghi nhận các khoảng thời gian app đang phát âm thanh (theo `performance.now()`, ms),
 * để micro không chấm nhầm tiếng loa của chính app.
 */

interface Interval {
  start: number;
  end: number;
}

let intervals: Interval[] = [];
let tailMs = 150;

function prune(now: number) {
  if (intervals.some((i) => i.end < now)) intervals = intervals.filter((i) => i.end >= now);
}

/** Đánh dấu app sẽ phát âm thanh trong [startMs, endMs] (+ khoảng tắt `tailMs`). */
export function markAppAudio(startMs: number, endMs: number): void {
  const now = performance.now();
  prune(now);
  intervals.push({ start: startMs, end: Math.max(startMs, endMs) + tailMs });
}

/** true nếu tại `now` app đang (hoặc vừa) phát âm thanh. */
export function isAppAudioActive(now = performance.now()): boolean {
  prune(now);
  return intervals.some((i) => now >= i.start && now <= i.end);
}

/** Gọi khi dừng hết âm thanh: bỏ các khoảng chưa bắt đầu, cắt các khoảng đang chạy về now + tail. */
export function cutAppAudio(now = performance.now()): void {
  intervals = intervals
    .filter((i) => i.start <= now)
    .map((i) => ({ start: i.start, end: Math.min(i.end, now + tailMs) }));
  prune(now);
}

/** Khoảng tắt micro sau khi âm thanh của app kết thúc (ms). Mặc định 150. */
export function setAppAudioTailMs(ms: number): void {
  tailMs = Math.max(0, ms);
}

export function getAppAudioTailMs(): number {
  return tailMs;
}

/** Chỉ dùng trong test. */
export function _resetAppAudioActivity(): void {
  intervals = [];
  tailMs = 150;
}
