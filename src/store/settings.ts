import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { KEY_NAMES, type KeyName } from '@/content';

/** Supported keyboard sizes. */
export type KeyCount = 61 | 76 | 88;
export type Theme = 'dark' | 'light';
/** Font scale of the song view (Kho bài, F4). */
export type SongFontScale = 1 | 1.25 | 1.5 | 2;
export const SONG_FONT_SCALES: readonly SongFontScale[] = [1, 1.25, 1.5, 2];

/** MIDI range drawn for each keyboard size (61: C2–C7, 76: E1–G7, 88: A0–C8). */
export const KEY_RANGES: Readonly<Record<KeyCount, { low: number; high: number }>> = {
  61: { low: 36, high: 96 },
  76: { low: 28, high: 103 },
  88: { low: 21, high: 108 },
};

/**
 * Where notes come from (T-106):
 * - `midi`     a MIDI keyboard (Web MIDI)
 * - `mic`      acoustic piano / organ through the microphone (single notes → NoteEvent, chords
 *              graded by chroma, inversions not checked)
 * - `keyboard` the computer keyboard acts as a piano (keyboard fallback)
 * - `touch`    on-screen keys only
 * MIDI events are always accepted whatever the source; the source only drives the mic and the
 * keyboard fallback (see {@link isKeyboardFallbackActive}).
 */
export type InputSource = 'midi' | 'mic' | 'keyboard' | 'touch';
export const INPUT_SOURCES: readonly InputSource[] = ['midi', 'mic', 'keyboard', 'touch'];

export const MIC_TUNING_MIN_CENTS = -100;
export const MIC_TUNING_MAX_CENTS = 100;
export const MIC_CHORD_THRESHOLD_MIN = 0.3;
export const MIC_CHORD_THRESHOLD_MAX = 0.99;

export const CAPTURE_WINDOW_MIN_MS = 40;
export const CAPTURE_WINDOW_MAX_MS = 400;

/** Persisted user settings. */
export interface SettingsData {
  keyCount: KeyCount;
  theme: Theme;
  /** Chord capture window (ms) — notes within it count as one chord. */
  captureWindowMs: number;
  /** Computer keyboard acts as a piano (A S D F … / W E T …). */
  keyboardFallback: boolean;
  /** Master volume 0..1. */
  volume: number;
  showNoteNames: boolean;
  /** Keys pre-selected in drills (Chord Drill / Nghe bậc). Empty = all 12. */
  preferredKeys: KeyName[];
  /** Selected MIDI input id, null = all inputs. */
  midiInputId: string | null;
  /** Lyric/chord font scale of the song view (persisted, shared by all songs). */
  songFontScale: SongFontScale;
  /** Note source (T-106). Default 'keyboard'; switched to 'midi' automatically the first time a
   *  MIDI device shows up unless the user picked a source ({@link inputSourceChosen}). */
  inputSource: InputSource;
  /** True once the user picked `inputSource` explicitly (disables the MIDI auto-switch). */
  inputSourceChosen: boolean;
  /** Mic tuning offset vs A440 in cents (from "Chỉnh dây chuẩn"), −100..100. */
  micTuningCents: number;
  /** Mic noise floor (linear RMS, from "Đo nhiễu"); null = io default. */
  micNoiseFloor: number | null;
  /** matchChroma score (0..1) a mic chord must hold ≥ 250 ms to count as correct. */
  micChordThreshold: number;
}

export interface SettingsActions {
  /** Shallow-merges a patch (values are clamped/validated). */
  update(patch: Partial<SettingsData>): void;
  setKeyCount(n: KeyCount): void;
  setTheme(t: Theme): void;
  toggleTheme(): void;
  setCaptureWindowMs(ms: number): void;
  setKeyboardFallback(on: boolean): void;
  setVolume(v: number): void;
  setShowNoteNames(on: boolean): void;
  setPreferredKeys(keys: KeyName[]): void;
  setMidiInputId(id: string | null): void;
  setSongFontScale(scale: SongFontScale): void;
  /** Explicit user choice (marks `inputSourceChosen`). */
  setInputSource(source: InputSource): void;
  setMicTuningCents(cents: number): void;
  setMicNoiseFloor(floor: number | null): void;
  setMicChordThreshold(threshold: number): void;
  reset(): void;
}

export type SettingsState = SettingsData & SettingsActions;

export const DEFAULT_SETTINGS: Readonly<SettingsData> = {
  keyCount: 76,
  theme: 'dark',
  captureWindowMs: 120,
  keyboardFallback: false,
  volume: 0.8,
  showNoteNames: false,
  preferredKeys: [],
  midiInputId: null,
  songFontScale: 1,
  inputSource: 'keyboard',
  inputSourceChosen: false,
  micTuningCents: 0,
  micNoiseFloor: null,
  micChordThreshold: 0.75,
};

/** Persist format version (2 = T-106 input source / mic fields). */
export const SETTINGS_VERSION = 2;

export const SETTINGS_STORAGE_KEY = 'pianoear-settings';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isKeyCount = (n: unknown): n is KeyCount => n === 61 || n === 76 || n === 88;
const isSongFontScale = (n: unknown): n is SongFontScale =>
  (SONG_FONT_SCALES as readonly unknown[]).includes(n);
const isInputSource = (v: unknown): v is InputSource =>
  typeof v === 'string' && (INPUT_SOURCES as readonly string[]).includes(v);
const isKeyName = (k: unknown): k is KeyName =>
  typeof k === 'string' && (KEY_NAMES as readonly string[]).includes(k);

/** Validates/clamps a (possibly untrusted) patch. Invalid fields are dropped. */
export function sanitizeSettings(patch: Partial<Record<keyof SettingsData, unknown>>) {
  const out: Partial<SettingsData> = {};
  if (isKeyCount(patch.keyCount)) out.keyCount = patch.keyCount;
  if (patch.theme === 'dark' || patch.theme === 'light') out.theme = patch.theme;
  if (typeof patch.captureWindowMs === 'number' && Number.isFinite(patch.captureWindowMs))
    out.captureWindowMs = Math.round(
      clamp(patch.captureWindowMs, CAPTURE_WINDOW_MIN_MS, CAPTURE_WINDOW_MAX_MS),
    );
  if (typeof patch.keyboardFallback === 'boolean') out.keyboardFallback = patch.keyboardFallback;
  if (typeof patch.volume === 'number' && Number.isFinite(patch.volume))
    out.volume = clamp(patch.volume, 0, 1);
  if (typeof patch.showNoteNames === 'boolean') out.showNoteNames = patch.showNoteNames;
  if (Array.isArray(patch.preferredKeys))
    out.preferredKeys = [...new Set(patch.preferredKeys.filter(isKeyName))];
  if (patch.midiInputId === null || typeof patch.midiInputId === 'string')
    out.midiInputId = patch.midiInputId;
  if (isSongFontScale(patch.songFontScale)) out.songFontScale = patch.songFontScale;
  if (isInputSource(patch.inputSource)) out.inputSource = patch.inputSource;
  if (typeof patch.inputSourceChosen === 'boolean') out.inputSourceChosen = patch.inputSourceChosen;
  if (typeof patch.micTuningCents === 'number' && Number.isFinite(patch.micTuningCents))
    out.micTuningCents = clamp(patch.micTuningCents, MIC_TUNING_MIN_CENTS, MIC_TUNING_MAX_CENTS);
  if (patch.micNoiseFloor === null) out.micNoiseFloor = null;
  else if (
    typeof patch.micNoiseFloor === 'number' &&
    Number.isFinite(patch.micNoiseFloor) &&
    patch.micNoiseFloor >= 0
  )
    out.micNoiseFloor = patch.micNoiseFloor;
  if (typeof patch.micChordThreshold === 'number' && Number.isFinite(patch.micChordThreshold))
    out.micChordThreshold = clamp(
      patch.micChordThreshold,
      MIC_CHORD_THRESHOLD_MIN,
      MIC_CHORD_THRESHOLD_MAX,
    );
  return out;
}

/**
 * Persisted v1 → v2 (pure, exported for tests). v1 had no input source: users who had the
 * keyboard fallback on keep 'keyboard', everyone else keeps the old behaviour (fallback off) as
 * 'midi'. Both count as an explicit choice so the MIDI auto-switch never overrides them.
 */
export function migrateSettings(persisted: unknown, version: number): unknown {
  if (!persisted || typeof persisted !== 'object') return persisted;
  const old = persisted as Record<string, unknown>;
  if (version < 2 && !isInputSource(old.inputSource))
    return {
      ...old,
      inputSource: old.keyboardFallback === true ? 'keyboard' : 'midi',
      inputSourceChosen: true,
    };
  return old;
}

/** Keyboard fallback rule (T-106): on when the source is 'keyboard' OR the legacy toggle is on. */
export function isKeyboardFallbackActive(
  s: Pick<SettingsData, 'inputSource' | 'keyboardFallback'>,
): boolean {
  return s.inputSource === 'keyboard' || s.keyboardFallback;
}

/** Global settings store, persisted to localStorage (`pianoear-settings`). */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(sanitizeSettings(patch)),
      setKeyCount: (keyCount) => set(sanitizeSettings({ keyCount })),
      setTheme: (theme) => set(sanitizeSettings({ theme })),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      setCaptureWindowMs: (captureWindowMs) => set(sanitizeSettings({ captureWindowMs })),
      setKeyboardFallback: (keyboardFallback) => set({ keyboardFallback }),
      setVolume: (volume) => set(sanitizeSettings({ volume })),
      setShowNoteNames: (showNoteNames) => set({ showNoteNames }),
      setPreferredKeys: (preferredKeys) => set(sanitizeSettings({ preferredKeys })),
      setMidiInputId: (midiInputId) => set({ midiInputId }),
      setSongFontScale: (songFontScale) => set(sanitizeSettings({ songFontScale })),
      setInputSource: (inputSource) =>
        set({ ...sanitizeSettings({ inputSource }), inputSourceChosen: true }),
      setMicTuningCents: (micTuningCents) => set(sanitizeSettings({ micTuningCents })),
      setMicNoiseFloor: (micNoiseFloor) => set(sanitizeSettings({ micNoiseFloor })),
      setMicChordThreshold: (micChordThreshold) => set(sanitizeSettings({ micChordThreshold })),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: SETTINGS_VERSION,
      migrate: (persisted, version) => migrateSettings(persisted, version) as SettingsState,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): SettingsData => ({
        keyCount: s.keyCount,
        theme: s.theme,
        captureWindowMs: s.captureWindowMs,
        keyboardFallback: s.keyboardFallback,
        volume: s.volume,
        showNoteNames: s.showNoteNames,
        preferredKeys: s.preferredKeys,
        midiInputId: s.midiInputId,
        songFontScale: s.songFontScale,
        inputSource: s.inputSource,
        inputSourceChosen: s.inputSourceChosen,
        micTuningCents: s.micTuningCents,
        micNoiseFloor: s.micNoiseFloor,
        micChordThreshold: s.micChordThreshold,
      }),
      // Drop anything invalid coming from storage (older versions, manual edits).
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeSettings(
          persisted && typeof persisted === 'object'
            ? (persisted as Partial<Record<keyof SettingsData, unknown>>)
            : {},
        ),
      }),
    },
  ),
);

/** Non-React read of the current settings. */
export function getSettings(): SettingsData {
  return useSettings.getState();
}

/** MIDI range for the configured keyboard size. */
export function keyRangeOf(keyCount: KeyCount): { low: number; high: number } {
  return KEY_RANGES[keyCount];
}
