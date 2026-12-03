import type { NoteBus } from './bus';
import type { NoteEvent, Unsubscribe } from './types';

export interface CapturedChord {
  /** Tập nốt của hợp âm, tăng dần, không trùng. Gồm nốt mới bấm + (tùy chọn) nốt còn giữ/pedal. */
  notes: number[];
  /** Chỉ các nốt noteon thuộc nhóm này (tăng dần, không trùng). */
  newNotes: number[];
  /** time của noteon đầu tiên / cuối cùng trong nhóm (ms, performance.now). */
  firstAt: number;
  lastAt: number;
  /** Thời điểm phát hợp âm (now()). */
  emittedAt: number;
}

export interface ChordCaptureOptions {
  /** Cửa sổ gom tính từ nốt đầu tiên của nhóm (ms). Mặc định 120. */
  windowMs?: number;
  onChord: (chord: CapturedChord) => void;
  /** Gộp nốt vẫn đang đè phím từ trước (mặc định true). */
  includeHeld?: boolean;
  /** Gộp nốt đã nhả nhưng pedal còn giữ (mặc định true). */
  includeSustained?: boolean;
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
  const includeSustained = opts.includeSustained ?? true;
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
    if (includeSustained) for (const n of sustained) all.add(n);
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
