export interface TapTempoOptions {
  /** Số khoảng gõ gần nhất để lấy trung bình (4–8). Mặc định 6. */
  window?: number;
  /** Khoảng giữa 2 lần gõ lớn hơn mức này (ms) → bắt đầu lại. Mặc định 2000. */
  maxGapMs?: number;
  /** Cần ít nhất bao nhiêu khoảng mới trả bpm. Mặc định 3 (tức 4 lần gõ). */
  minIntervals?: number;
}

export interface TapTempo {
  /** Ghi một lần gõ tại `timeMs` (vd. performance.now()). Trả bpm hoặc null nếu chưa đủ dữ liệu. */
  tap(timeMs: number): number | null;
  reset(): void;
}

/** Tap tempo thuần: trung bình các khoảng gõ gần nhất, bỏ khoảng > 2 s (coi là bắt đầu lại). */
export function createTapTempo(opts: TapTempoOptions = {}): TapTempo {
  const windowSize = Math.max(1, Math.round(opts.window ?? 6));
  const maxGap = opts.maxGapMs ?? 2000;
  const minIntervals = Math.max(1, Math.min(windowSize, opts.minIntervals ?? 3));
  let last: number | null = null;
  let intervals: number[] = [];

  return {
    tap(time) {
      if (last !== null) {
        const d = time - last;
        if (d <= 0) return null;
        if (d > maxGap) intervals = [];
        else {
          intervals.push(d);
          if (intervals.length > windowSize) intervals.shift();
        }
      }
      last = time;
      if (intervals.length < minIntervals) return null;
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      return Math.round((60000 / avg) * 10) / 10;
    },
    reset() {
      last = null;
      intervals = [];
    },
  };
}
