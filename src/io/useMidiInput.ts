import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { midiBus } from './bus';
import { heldNotes as globalHeld, type HeldNotesTracker } from './heldNotes';
import {
  getMidiState,
  initMidi,
  midiStats,
  selectMidiInput,
  subscribeMidiState,
  type MidiInputInfo,
  type MidiStatus,
} from './midiInput';

export interface UseMidiInputOptions {
  /** Tự gọi initMidi() khi mount (mặc định true). Lưu ý Chrome có thể hiện hộp xin quyền. */
  autoInit?: boolean;
  /** Có theo dõi nốt đang giữ không (mặc định true). Tắt nếu chỉ cần danh sách thiết bị. */
  trackNotes?: boolean;
  /** Tracker nguồn (mặc định heldNotes toàn cục). */
  tracker?: HeldNotesTracker;
}

export interface UseMidiInputResult {
  supported: boolean;
  status: MidiStatus;
  error: string | null;
  inputs: MidiInputInfo[];
  selectedId: string | null;
  select(id: string | null): void;
  init(): Promise<unknown>;
  /** Nốt đang đè phím (tăng dần). Cập nhật tối đa 1 lần / khung hình. */
  heldNotes: number[];
  /** Nốt đang kêu (tính pedal). */
  soundingNotes: number[];
  sustain: boolean;
  lastLatencyMs: number | null;
}

interface NotesSnapshot {
  held: number[];
  sounding: number[];
  sustain: boolean;
  latency: number | null;
}

const raf: (cb: () => void) => number =
  typeof requestAnimationFrame === 'function'
    ? (cb) => requestAnimationFrame(cb)
    : (cb) => setTimeout(cb, 16) as unknown as number;
const caf: (id: number) => void =
  typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : (id) => clearTimeout(id);

/**
 * Hook trạng thái MIDI. Event nốt KHÔNG đi qua React; phần hiển thị nốt được gộp theo
 * requestAnimationFrame nên tối đa ~60 lần render/giây dù bấm dồn dập.
 * Feature cần phản ứng từng nốt nên dùng `midiBus.subscribe` trực tiếp.
 */
export function useMidiInput(options: UseMidiInputOptions = {}): UseMidiInputResult {
  const { autoInit = true, trackNotes = true, tracker = globalHeld } = options;
  const midi = useSyncExternalStore(subscribeMidiState, getMidiState, getMidiState);

  const [notes, setNotes] = useState<NotesSnapshot>(() => ({
    held: tracker.getHeld(),
    sounding: tracker.getSounding(),
    sustain: tracker.isSustainOn(),
    latency: midiStats.lastLatencyMs,
  }));

  useEffect(() => {
    if (autoInit) void initMidi();
  }, [autoInit]);

  useEffect(() => {
    if (!trackNotes) return;
    let frame: number | null = null;
    const flush = () => {
      frame = null;
      setNotes((prev) => {
        const next: NotesSnapshot = {
          held: tracker.getHeld(),
          sounding: tracker.getSounding(),
          sustain: tracker.isSustainOn(),
          latency: midiStats.lastLatencyMs,
        };
        return prev.held === next.held &&
          prev.sounding === next.sounding &&
          prev.sustain === next.sustain &&
          prev.latency === next.latency
          ? prev
          : next;
      });
    };
    const schedule = () => {
      if (frame === null) frame = raf(flush);
    };
    const un1 = tracker.subscribe(schedule);
    const un2 = midiBus.subscribe(schedule); // độ trễ đổi cả khi tập nốt không đổi
    schedule();
    return () => {
      un1();
      un2();
      if (frame !== null) caf(frame);
    };
  }, [trackNotes, tracker]);

  const select = useCallback((id: string | null) => selectMidiInput(id), []);
  const init = useCallback(() => initMidi(), []);

  return {
    supported: midi.supported,
    status: midi.status,
    error: midi.error,
    inputs: midi.inputs,
    selectedId: midi.selectedId,
    select,
    init,
    heldNotes: notes.held,
    soundingNotes: notes.sounding,
    sustain: notes.sustain,
    lastLatencyMs: notes.latency,
  };
}
