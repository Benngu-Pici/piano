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
};

export const SETTINGS_STORAGE_KEY = 'pianoear-settings';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isKeyCount = (n: unknown): n is KeyCount => n === 61 || n === 76 || n === 88;
const isSongFontScale = (n: unknown): n is SongFontScale =>
  (SONG_FONT_SCALES as readonly unknown[]).includes(n);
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
  return out;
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
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 1,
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
