import type { NoteBus } from './bus';
import type { NoteEvent, Unsubscribe } from './types';

export interface CapturedChord {
  /**
   * Tập nốt của hợp âm, tăng dần, không trùng. Mặc định (an toàn để chấm điểm) = nốt bấm trong
   * nhóm này + nốt vẫn đang đè phím + nốt pedal từ trước thấp hơn mọi nốt của nhóm (bass).
   * Nốt ngân khác từ hợp âm trước KHÔNG được gộp (xem `includeSustained`).
   */
  notes: number[];
  /** Chỉ các nốt noteon thuộc nhóm này (tăng dần, không trùng). */
  newNotes: number[];
  /** time của noteon đầu tiên / cuối cùng trong nhóm (ms, performance.now). */
  firstAt: number;
  lastAt: number;
  /** Thời điểm phát hợp âm (now()). */
  emittedAt: number;
}

export type SustainMode = 'group' | 'bass' | 'all';

export interface ChordCaptureOptions {
  /** Cửa sổ gom tính từ nốt đầu tiên của nhóm (ms). Mặc định 120. */
  windowMs?: number;
  onChord: (chord: CapturedChord) => void;
  /** Gộp nốt vẫn đang đè phím từ trước (mặc định true). */
  includeHeld?: boolean;
  /**
   * Cách gộp nốt đã nhả phím nhưng còn ngân nhờ pedal (BUG-001):
   * - `'bass'` (mặc định, an toàn để chấm): nốt pedal bấm trong chính nhóm này + nốt pedal từ
   *   trước nếu THẤP HƠN mọi nốt của nhóm (bass tay trái rồi hợp âm tay phải). Nốt ngân từ hợp
   *   âm trước nằm ngang/trên bass mới bị bỏ (C → Am không thành Am7).
   * - `'group'` / `false`: chỉ nốt pedal đã bấm trong chính nhóm này.
   * - `'all'` / `true`: hành vi cũ — gộp mọi nốt đang ngân nhờ pedal.
   */
  includeSustained?: SustainMode | boolean;
  /** Đồng hồ (ms). Mặc định performance.now. */
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Nếu truyền, tự subscribe bus này. */
  bus?: NoteBus;
}

export interface ChordCapture {
  handle(e: NoteEvent): void;
  /** Đóng cửa sổ ngay và phát hợp âm (nếu đang có nhóm). */
  flush(): void;
  /** Hủy nhóm đang gom, xóa trạng thái giữ/pedal. */
  reset(): void;
  /** Gỡ khỏi bus + hủy timer. */
  dispose(): void;
  readonly pending: boolean;
}

const sortNum = (a: number, b: number) => a - b;

/**
 * Gom các noteon đến trong `windowMs` kể từ nốt đầu nhóm thành một hợp âm.
 * Logic thuần: tự theo dõi nốt giữ/pedal từ chính các event nhận được.
 */
export function createChordCapture(opts: ChordCaptureOptions): ChordCapture {
  const windowMs = opts.windowMs ?? 120;
  const includeHeld = opts.includeHeld ?? true;
  const sustainOpt = opts.includeSustained;
  const sustainMode: SustainMode =
    sustainOpt === undefined
      ? 'bass'
      : sustainOpt === true
        ? 'all'
        : sustainOpt === false
          ? 'group'
          : sustainOpt;
  const now = opts.now ?? (() => performance.now());
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));

  const pressed = new Set<number>();
  const sustained = new Set<number>();
  let sustainOn = false;

  let group: { notes: Set<number>; firstAt: number; lastAt: number } | null = null;
  let timer: unknown = null;

  const emit = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    const g = group;
    group = null;
    if (!g) return;
    const all = new Set(g.notes);
    if (includeHeld) for (const n of pressed) all.add(n);
    if (sustainMode === 'all') {
      for (const n of sustained) all.add(n);
    } else if (sustainMode === 'bass' && g.notes.size > 0) {
      const lowestNew = Math.min(...g.notes);
      for (const n of sustained) if (n < lowestNew) all.add(n);
    }
    opts.onChord({
      notes: [...all].sort(sortNum),
      newNotes: [...g.notes].sort(sortNum),
      firstAt: g.firstAt,
      lastAt: g.lastAt,
      emittedAt: now(),
    });
  };

  const handle = (e: NoteEvent) => {
    if (e.type === 'noteon' && e.note !== undefined) {
      pressed.add(e.note);
      sustained.delete(e.note);
      if (!group) {
        group = { notes: new Set([e.note]), firstAt: e.time, lastAt: e.time };
        timer = setTimer(emit, windowMs);
      } else {
        group.notes.add(e.note);
        group.lastAt = Math.max(group.lastAt, e.time);
      }
    } else if (e.type === 'noteoff' && e.note !== undefined) {
      if (pressed.delete(e.note) && sustainOn) sustained.add(e.note);
    } else if (e.type === 'sustain') {
      sustainOn = e.value === true;
      if (!sustainOn) sustained.clear();
    }
  };

  const unsub: Unsubscribe | null = opts.bus ? opts.bus.subscribe(handle) : null;

  return {
    handle,
    flush: emit,
    reset() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      group = null;
      pressed.clear();
      sustained.clear();
      sustainOn = false;
    },
    dispose() {
      unsub?.();
      if (timer !== null) clearTimer(timer);
      timer = null;
      group = null;
    },
    get pending() {
      return group !== null;
    },
  };
}
