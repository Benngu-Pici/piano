/**
 * UI contract of the input-source picker + mic calibration wiring (T-106). Boundary with the
 * styled pages (Settings / DeviceCheck): keep stable, add fields rather than rename/remove.
 */
import type { MicOptions } from '@/io';
import type { InputSource } from '@/store/settings';

export type { InputSource, MicOptions };

/** Props for io's `DeviceCheckRaw` that persist mic calibration into the settings store. */
export interface DeviceCheckMicProps {
  /** Saved tuning / noise floor (stable object while they do not change). */
  micOptions: MicOptions;
  /** "Đo nhiễu" result → settings.micNoiseFloor. */
  onMicNoiseFloor: (noiseFloor: number) => void;
  /** "Chỉnh dây chuẩn" result → settings.micTuningCents. */
  onMicTuning: (tuningCents: number) => void;
}

export interface InputSourceApi {
  /** Current source (settings.inputSource). */
  inputSource: InputSource;
  /** All sources, in display order. */
  sources: readonly InputSource[];
  /** Explicit choice (also stops the MIDI auto-switch). Starting/stopping the mic is done by the
   *  settings effects; call this from a user gesture so the mic AudioContext can start. */
  setInputSource(source: InputSource): void;
  /** True when the computer keyboard plays notes (source 'keyboard' or legacy toggle on). */
  keyboardFallbackActive: boolean;
  /** Mic chord threshold 0.3..0.99 (default 0.75). */
  micChordThreshold: number;
  setMicChordThreshold(threshold: number): void;
  /** Chord drills cannot check inversions with the mic (show a note when false). */
  inversionCheck: boolean;
  /** Spread onto `<DeviceCheckRaw {...deviceCheckMicProps} />`. */
  deviceCheckMicProps: DeviceCheckMicProps;
}
