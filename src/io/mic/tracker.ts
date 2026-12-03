import type { NoteEvent } from '../types';
import { rms as computeRms } from './fft';
import { detectPitch, freqToMidi, PITCH_MAX_FREQ, PITCH_MIN_FREQ, type PitchResult } from './pitch';

export interface MicTrackerOptions {
  /** Độ lệch dây đàn so với A440 (cent, + = cao hơn). */
  tuningCents: number;
  /** Mức nhiễu nền (RMS tuyến tính) đo khi im lặng. */
  noiseFloor: number;
  /** Cổng mức = max(minRms, noiseFloor × noiseMargin). */
  noiseMargin: number;
  minRms: number;
  /** Độ rõ cao độ tối thiểu (1 − CMNDF). */
  minClarity: number;
  /** Số khung liên tiếp cùng nốt trước khi phát noteon. */
  stableFrames: number;
  /** Số khung im lặng/không rõ cao độ trước khi phát noteoff. */
  releaseFrames: number;
  /** Onset: RMS khung hiện tại > min(RMS các khung gần đây) × onsetRatio. */
  onsetRatio: number;
  onsetLookback: number;
  /** Sau một onset, bỏ qua onset mới trong chừng này khung. */
  onsetRefractory: number;
  minFreq: number;
  maxFreq: number;
  /** true → app đang phát âm thanh: đóng băng, không phát event. */
  isSuppressed: () => boolean;
}

export const DEFAULT_TRACKER_OPTIONS: MicTrackerOptions = {
  tuningCents: 0,
  noiseFloor: 0.002,
  noiseMargin: 3,
  minRms: 0.003,
  minClarity: 0.75,
  stableFrames: 3,
  releaseFrames: 4,
  onsetRatio: 2,
  onsetLookback: 6,
  onsetRefractory: 8,
  minFreq: PITCH_MIN_FREQ,
  maxFreq: PITCH_MAX_FREQ,
  isSuppressed: () => false,
};

/** Kết quả phân tích một khung. */
export interface MicFrame {
  time: number;
  rms: number;
  pitch: PitchResult | null;
  /** Nốt MIDI gần nhất (đã trừ tuningCents) nếu khung hợp lệ. */
  pitchNote: number | null;
  /** Lệch cent so với `pitchNote` (đã trừ tuningCents). */
  cents: number | null;
  onset: boolean;
  suppressed: boolean;
  /** Nốt đang "bật" (đã phát noteon). */
  active: number | null;
}

export interface MicTracker {
  process(samples: ArrayLike<number>, sampleRate: number, time: number): MicFrame;
  /** Tắt nốt đang bật (nếu có) và xóa trạng thái. */
  reset(time: number): void;
  setOptions(p: Partial<MicTrackerOptions>): void;
  getOptions(): Readonly<MicTrackerOptions>;
  getActive(): number | null;
}

/** RMS → velocity 1..127 (−60 dBFS → 1, −10 dBFS → 127). */
export function rmsToVelocity(r: number): number {
  const db = 20 * Math.log10(Math.max(r, 1e-9));
  return Math.max(1, Math.min(127, Math.round(((db + 60) / 50) * 127)));
}

/**
 * Bộ ổn định nốt từ khung âm thanh (thuần, test được với thời gian giả):
 * - noteon khi cùng một nốt ≥ `stableFrames` khung liên tiếp và mức > cổng nhiễu;
 * - noteoff khi im lặng `releaseFrames` khung hoặc đổi nốt;
 * - đánh lại cùng nốt: phát hiện onset (năng lượng tăng vọt) → noteoff + noteon;
 * - khi `isSuppressed()` (loa của app đang kêu): đóng băng, không phát gì.
 */
export function createMicTracker(
  emit: (e: NoteEvent) => void,
  options: Partial<MicTrackerOptions> = {},
): MicTracker {
  const opts: MicTrackerOptions = { ...DEFAULT_TRACKER_OPTIONS, ...options };
  let active: number | null = null;
  let candidate: number | null = null;
  let count = 0;
  let silent = 0;
  let history: number[] = [];
  let refractory = 0;
  let onsetPending = false;

  const noteOn = (note: number, r: number, time: number) => {
    active = note;
    emit({ type: 'noteon', note, velocity: rmsToVelocity(r), time, source: 'mic' });
  };
  const noteOff = (time: number) => {
    if (active === null) return;
    const note = active;
    active = null;
    emit({ type: 'noteoff', note, velocity: 0, time, source: 'mic' });
  };

  return {
    process(samples, sampleRate, time) {
      const r = computeRms(samples);
      if (opts.isSuppressed()) {
        // Đóng băng: giữ nốt đang bật, nhưng phải ổn định lại sau khi loa im.
        candidate = null;
        count = 0;
        history = [];
        onsetPending = false;
        return {
          time,
          rms: r,
          pitch: null,
          pitchNote: null,
          cents: null,
          onset: false,
          suppressed: true,
          active,
        };
      }

      const gate = Math.max(opts.minRms, opts.noiseFloor * opts.noiseMargin);
      let onset = false;
      if (refractory > 0) refractory--;
      else if (history.length > 0 && r > gate && r > Math.min(...history) * opts.onsetRatio) {
        onset = true;
        refractory = opts.onsetRefractory;
        onsetPending = true;
        candidate = null;
        count = 0;
      }
      history.push(r);
      if (history.length > opts.onsetLookback) history.shift();

      // Trễ (hysteresis): giữ nốt đang kêu tới khi xuống dưới 70% cổng.
      const levelOk = r >= (active !== null ? gate * 0.7 : gate);
      const pitch = levelOk
        ? detectPitch(samples, sampleRate, { minFreq: opts.minFreq, maxFreq: opts.maxFreq })
        : null;
      let pitchNote: number | null = null;
      let cents: number | null = null;

      if (pitch && pitch.clarity >= opts.minClarity) {
        const m = freqToMidi(pitch.freq) - opts.tuningCents / 100;
        pitchNote = Math.round(m);
        cents = (m - pitchNote) * 100;
        silent = 0;
        if (pitchNote === candidate) count++;
        else {
          candidate = pitchNote;
          count = 1;
        }
        if (count >= opts.stableFrames) {
          if (active === null) noteOn(pitchNote, r, time);
          else if (pitchNote !== active || onsetPending) {
            noteOff(time);
            noteOn(pitchNote, r, time);
          }
          onsetPending = false;
        }
      } else {
        candidate = null;
        count = 0;
        silent++;
        if (active !== null && silent >= opts.releaseFrames) {
          noteOff(time);
          onsetPending = false;
        }
      }
      return { time, rms: r, pitch, pitchNote, cents, onset, suppressed: false, active };
    },
    reset(time) {
      noteOff(time);
      candidate = null;
      count = 0;
      silent = 0;
      history = [];
      refractory = 0;
      onsetPending = false;
    },
    setOptions(p) {
      Object.assign(opts, p);
    },
    getOptions: () => opts,
    getActive: () => active,
  };
}
