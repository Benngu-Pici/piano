/** Nguồn phát sinh event nốt. */
export type NoteSource = 'midi' | 'keyboard' | 'pointer' | 'mic';

/**
 * Event nốt đi qua bus (MIDI thật, bàn phím máy tính, bấm chuột trên phím ảo).
 * - `noteon` / `noteoff`: có `note` (số MIDI 0–127) và `velocity` (0–127).
 * - `sustain`: có `value` (true = đạp pedal, CC64 ≥ 64).
 * `time` tính theo `performance.now()` (ms).
 */
export interface NoteEvent {
  type: 'noteon' | 'noteoff' | 'sustain';
  note?: number;
  velocity?: number;
  value?: boolean;
  time: number;
  source: NoteSource;
  /** id thiết bị MIDI (chỉ có khi source = 'midi'). */
  inputId?: string;
}

export type NoteListener = (e: NoteEvent) => void;
export type Unsubscribe = () => void;
