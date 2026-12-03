import type { NoteEvent, NoteListener, Unsubscribe } from './types';

export interface NoteBus {
  subscribe(listener: NoteListener): Unsubscribe;
  emit(e: NoteEvent): void;
  /** Số listener hiện tại (debug/test). */
  size(): number;
}

/** Tạo một bus pub/sub đồng bộ. Lỗi trong một listener không chặn listener khác. */
export function createNoteBus(): NoteBus {
  const listeners = new Set<NoteListener>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(e) {
      // Sao chép để listener tự hủy đăng ký trong lúc emit vẫn an toàn.
      for (const l of [...listeners]) {
        try {
          l(e);
        } catch (err) {
          console.error('[midiBus] listener error', err);
        }
      }
    },
    size: () => listeners.size,
  };
}

/** Bus dùng chung toàn app: MIDI thật + fallback bàn phím + phím ảo đều đổ vào đây. */
export const midiBus: NoteBus = createNoteBus();
