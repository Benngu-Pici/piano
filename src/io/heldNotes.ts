import { midiBus, type NoteBus } from './bus';
import type { NoteEvent, Unsubscribe } from './types';

export interface HeldNotesTracker {
  /** Xử lý một event (bus gọi tự động nếu tạo bằng `attach`). */
  handle(e: NoteEvent): void;
  /** Nốt đang bị giữ phím (tay còn đè), tăng dần. */
  getHeld(): number[];
  /** Nốt đang kêu = đang giữ ∪ đã nhả nhưng pedal còn đạp, tăng dần. */
  getSounding(): number[];
  isSustainOn(): boolean;
  /** Lắng nghe thay đổi tập nốt (gọi đồng bộ sau mỗi event làm thay đổi). */
  subscribe(listener: () => void): Unsubscribe;
  reset(): void;
}

const sortNum = (a: number, b: number) => a - b;

export function createHeldNotesTracker(): HeldNotesTracker {
  const pressed = new Set<number>();
  const sustained = new Set<number>();
  let sustainOn = false;
  const listeners = new Set<() => void>();
  let heldCache: number[] | null = null;
  let soundingCache: number[] | null = null;

  const changed = () => {
    heldCache = null;
    soundingCache = null;
    for (const l of [...listeners]) l();
  };

  return {
    handle(e) {
      if (e.type === 'noteon' && e.note !== undefined) {
        if (pressed.has(e.note) && !sustained.has(e.note)) return;
        pressed.add(e.note);
        sustained.delete(e.note);
        changed();
      } else if (e.type === 'noteoff' && e.note !== undefined) {
        if (!pressed.delete(e.note)) return;
        if (sustainOn) sustained.add(e.note);
        changed();
      } else if (e.type === 'sustain') {
        const on = e.value === true;
        if (on === sustainOn) return;
        sustainOn = on;
        if (!on) sustained.clear();
        changed();
      }
    },
    getHeld() {
      heldCache ??= [...pressed].sort(sortNum);
      return heldCache;
    },
    getSounding() {
      soundingCache ??= [...new Set([...pressed, ...sustained])].sort(sortNum);
      return soundingCache;
    },
    isSustainOn: () => sustainOn,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset() {
      pressed.clear();
      sustained.clear();
      sustainOn = false;
      changed();
    },
  };
}

/** Tạo tracker và gắn vào bus. Trả về tracker + hàm gỡ. */
export function attachHeldNotes(bus: NoteBus): { tracker: HeldNotesTracker; detach: Unsubscribe } {
  const tracker = createHeldNotesTracker();
  const detach = bus.subscribe((e) => tracker.handle(e));
  return { tracker, detach };
}

/** Tracker toàn cục gắn sẵn vào `midiBus`. Mảng trả về được cache (cùng tham chiếu nếu không đổi). */
export const heldNotes: HeldNotesTracker = attachHeldNotes(midiBus).tracker;
