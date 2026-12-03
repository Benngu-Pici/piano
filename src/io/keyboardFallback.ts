import { midiBus, type NoteBus } from './bus';

export interface KeyboardKeyMap {
  /** KeyboardEvent.code (phím vật lý, không phụ thuộc bộ gõ tiếng Việt). */
  code: string;
  /** Nhãn hiển thị trên UI. */
  label: string;
  /** Khoảng cách nửa cung so với C của quãng tám hiện tại. */
  offset: number;
  black: boolean;
}

/**
 * Hàng giữa A S D F G H J K L ; = phím trắng C..E (quãng tám sau),
 * hàng trên W E T Y U O P = phím đen. Z/X = hạ/nâng quãng tám.
 */
export const KEYBOARD_MAP: readonly KeyboardKeyMap[] = [
  { code: 'KeyA', label: 'A', offset: 0, black: false },
  { code: 'KeyW', label: 'W', offset: 1, black: true },
  { code: 'KeyS', label: 'S', offset: 2, black: false },
  { code: 'KeyE', label: 'E', offset: 3, black: true },
  { code: 'KeyD', label: 'D', offset: 4, black: false },
  { code: 'KeyF', label: 'F', offset: 5, black: false },
  { code: 'KeyT', label: 'T', offset: 6, black: true },
  { code: 'KeyG', label: 'G', offset: 7, black: false },
  { code: 'KeyY', label: 'Y', offset: 8, black: true },
  { code: 'KeyH', label: 'H', offset: 9, black: false },
  { code: 'KeyU', label: 'U', offset: 10, black: true },
  { code: 'KeyJ', label: 'J', offset: 11, black: false },
  { code: 'KeyK', label: 'K', offset: 12, black: false },
  { code: 'KeyO', label: 'O', offset: 13, black: true },
  { code: 'KeyL', label: 'L', offset: 14, black: false },
  { code: 'KeyP', label: 'P', offset: 15, black: true },
  { code: 'Semicolon', label: ';', offset: 16, black: false },
];

export const OCTAVE_DOWN_CODE = 'KeyZ';
export const OCTAVE_UP_CODE = 'KeyX';
const MIN_OCTAVE = 1;
const MAX_OCTAVE = 7;

const OFFSET_BY_CODE = new Map(KEYBOARD_MAP.map((k) => [k.code, k.offset]));

export interface KeyboardFallbackOptions {
  /** Nơi nghe phím (mặc định window). */
  target?: EventTarget;
  bus?: NoteBus;
  /** Quãng tám của phím A (mặc định 4 → A = C4 = 60). */
  octave?: number;
  velocity?: number;
  onOctaveChange?: (octave: number) => void;
}

interface FallbackState {
  target: EventTarget;
  bus: NoteBus;
  octave: number;
  velocity: number;
  onOctaveChange: ((o: number) => void) | undefined;
  /** code → nốt MIDI đã phát (để keyup nhả đúng nốt dù đổi quãng tám giữa chừng). */
  down: Map<string, number>;
  onKeyDown: (e: Event) => void;
  onKeyUp: (e: Event) => void;
  onBlur: () => void;
}

let current: FallbackState | null = null;
/** Số lần đang bị tạm dừng (ref-count) — > 0 thì bỏ qua mọi phím. Giữ qua enable/disable. */
let suspendCount = 0;

/** Các `<input type>` nhập chữ — phím gõ vào đây không được thành nốt. */
const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
]);
/** Các `<input type>` không nhập chữ (checkbox, radio, range, nút…) — không chặn nốt. */
const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'image',
  'color',
  'file',
  'hidden',
]);

/** Bỏ qua phím khi đang gõ trong ô nhập chữ (checkbox/radio/range/nút thì không). */
export function isEditableTarget(t: EventTarget | null): boolean {
  if (!t || typeof (t as Element).tagName !== 'string') return false;
  const el = t as HTMLElement;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (TEXT_INPUT_TYPES.has(type)) return true;
    // type lạ/không hợp lệ → trình duyệt coi là text.
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return el.isContentEditable === true || el.getAttribute?.('contenteditable') === 'true';
}

function releaseAll(s: FallbackState) {
  const time = performance.now();
  for (const note of s.down.values()) {
    s.bus.emit({ type: 'noteoff', note, velocity: 0, time, source: 'keyboard' });
  }
  s.down.clear();
}

/** Bật fallback bàn phím máy tính → event nốt trên bus chung. Gọi lại sẽ thay cấu hình cũ. */
export function enableKeyboardFallback(opts: KeyboardFallbackOptions = {}): void {
  disableKeyboardFallback();
  const target = opts.target ?? window;
  const s: FallbackState = {
    target,
    bus: opts.bus ?? midiBus,
    octave: opts.octave ?? 4,
    velocity: opts.velocity ?? 90,
    onOctaveChange: opts.onOctaveChange,
    down: new Map(),
    onKeyDown: () => {},
    onKeyUp: () => {},
    onBlur: () => {},
  };

  s.onKeyDown = (ev: Event) => {
    const e = ev as KeyboardEvent;
    if (suspendCount > 0) return;
    // Trang đã tự xử lý phím này (phím tắt riêng) → không thành nốt.
    if (e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;
    if (e.code === OCTAVE_DOWN_CODE || e.code === OCTAVE_UP_CODE) {
      if (e.repeat) return;
      const next = Math.min(
        MAX_OCTAVE,
        Math.max(MIN_OCTAVE, s.octave + (e.code === OCTAVE_UP_CODE ? 1 : -1)),
      );
      if (next !== s.octave) {
        s.octave = next;
        s.onOctaveChange?.(next);
      }
      e.preventDefault();
      return;
    }
    const offset = OFFSET_BY_CODE.get(e.code);
    if (offset === undefined) return;
    e.preventDefault();
    if (e.repeat || s.down.has(e.code)) return;
    const note = (s.octave + 1) * 12 + offset;
    if (note < 0 || note > 127) return;
    s.down.set(e.code, note);
    s.bus.emit({
      type: 'noteon',
      note,
      velocity: s.velocity,
      time: performance.now(),
      source: 'keyboard',
    });
  };

  s.onKeyUp = (ev: Event) => {
    const e = ev as KeyboardEvent;
    const note = s.down.get(e.code);
    if (note === undefined) return;
    s.down.delete(e.code);
    s.bus.emit({ type: 'noteoff', note, velocity: 0, time: performance.now(), source: 'keyboard' });
  };

  s.onBlur = () => releaseAll(s);

  target.addEventListener('keydown', s.onKeyDown);
  target.addEventListener('keyup', s.onKeyUp);
  if (typeof window !== 'undefined') window.addEventListener('blur', s.onBlur);
  current = s;
}

export function disableKeyboardFallback(): void {
  const s = current;
  if (!s) return;
  releaseAll(s);
  s.target.removeEventListener('keydown', s.onKeyDown);
  s.target.removeEventListener('keyup', s.onKeyUp);
  if (typeof window !== 'undefined') window.removeEventListener('blur', s.onBlur);
  current = null;
}

/**
 * Tạm dừng fallback bàn phím (cho trang có phím tắt chữ riêng). Ref-counted: fallback chỉ
 * hoạt động lại khi mọi lời gọi đã resume. Lần suspend đầu tiên nhả mọi nốt fallback đang giữ.
 * Trả về hàm resume (gọi nhiều lần vô hại).
 */
export function suspendKeyboardFallback(): () => void {
  suspendCount += 1;
  if (suspendCount === 1 && current) releaseAll(current);
  let resumed = false;
  return () => {
    if (resumed) return;
    resumed = true;
    suspendCount = Math.max(0, suspendCount - 1);
  };
}

export function isKeyboardFallbackSuspended(): boolean {
  return suspendCount > 0;
}

export function isKeyboardFallbackEnabled(): boolean {
  return current !== null;
}

export function getKeyboardOctave(): number | null {
  return current?.octave ?? null;
}

/** Nốt MIDI hiện ứng với một code (để UI vẽ nhãn phím). */
export function keyboardCodeToMidi(code: string, octave = getKeyboardOctave() ?? 4): number | null {
  const offset = OFFSET_BY_CODE.get(code);
  return offset === undefined ? null : (octave + 1) * 12 + offset;
}
