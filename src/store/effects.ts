import {
  disableKeyboardFallback,
  enableKeyboardFallback,
  getMidiState,
  selectMidiInput,
  setMicOptions,
  setVolume,
  startMic,
  stopMic,
  subscribeMidiState,
  type MicOptions,
} from '@/io';
import { isKeyboardFallbackActive, useSettings, type SettingsData } from './settings';

/** Side effects the settings drive (injectable for tests). */
export interface SettingsEffectDeps {
  setVolume(v: number): void;
  setKeyboardFallback(on: boolean): void;
  selectMidiInput(id: string | null): void;
  /** Starts the microphone (inputSource = 'mic'). Default `startMic` from '@/io'. */
  startMic?(opts: MicOptions): void;
  /** Stops the microphone (inputSource left 'mic'). Default `stopMic`. */
  stopMic?(): void;
  /** Pushes new tuning/noise floor to a running mic. Default `setMicOptions`. */
  setMicOptions?(opts: MicOptions): void;
  /** MIDI device list (for the 'keyboard' → 'midi' auto-switch). Default io MIDI state. */
  getMidiState?(): { inputs: readonly unknown[] };
  /** Notifies MIDI state changes (listener reads `getMidiState`). Default io. */
  subscribeMidiState?(listener: () => void): () => void;
  /** Element receiving the `.dark` class (default document.documentElement). */
  root?: HTMLElement | null;
}

const defaultDeps: SettingsEffectDeps = {
  setVolume,
  setKeyboardFallback: (on) => (on ? enableKeyboardFallback() : disableKeyboardFallback()),
  selectMidiInput: (id) => {
    selectMidiInput(id);
  },
  startMic: (opts) => {
    void startMic(opts).catch((err: unknown) => console.warn('[settings] mic start failed', err));
  },
  stopMic,
  setMicOptions,
  getMidiState,
  subscribeMidiState,
};

/** Mic options derived from settings (noise floor omitted when not measured). */
export function micOptionsOf(
  s: Pick<SettingsData, 'micTuningCents' | 'micNoiseFloor'>,
): MicOptions {
  return s.micNoiseFloor === null
    ? { tuningCents: s.micTuningCents }
    : { tuningCents: s.micTuningCents, noiseFloor: s.micNoiseFloor };
}

/**
 * Applies settings to io/DOM now and whenever they change: volume, keyboard fallback, MIDI input,
 * microphone, `.dark` class on <html>. Call once from the app shell; returns an unsubscribe
 * function.
 *
 * Rules (T-106):
 * - keyboard fallback is on when `inputSource === 'keyboard'` or the legacy `keyboardFallback`
 *   toggle is on ({@link isKeyboardFallbackActive});
 * - `inputSource === 'mic'` → `startMic({ tuningCents, noiseFloor })`; leaving 'mic' → `stopMic()`;
 *   tuning/noise changes while on mic → `setMicOptions`;
 * - while the user never picked a source (`inputSourceChosen` false) and the source is
 *   'keyboard', the first MIDI device that shows up switches it to 'midi'.
 */
export function bindSettingsEffects(deps: SettingsEffectDeps = defaultDeps): () => void {
  const root =
    deps.root !== undefined
      ? deps.root
      : typeof document !== 'undefined'
        ? document.documentElement
        : null;
  let prev: SettingsData | null = null;
  const apply = (s: SettingsData) => {
    if (!prev || prev.volume !== s.volume) deps.setVolume(s.volume);
    const kb = isKeyboardFallbackActive(s);
    if (!prev || isKeyboardFallbackActive(prev) !== kb) deps.setKeyboardFallback(kb);
    if (!prev || prev.midiInputId !== s.midiInputId) deps.selectMidiInput(s.midiInputId);
    const wasMic = prev?.inputSource === 'mic';
    const isMic = s.inputSource === 'mic';
    if (isMic && !wasMic) deps.startMic?.(micOptionsOf(s));
    else if (!isMic && wasMic) deps.stopMic?.();
    else if (
      isMic &&
      prev &&
      (prev.micTuningCents !== s.micTuningCents || prev.micNoiseFloor !== s.micNoiseFloor)
    )
      deps.setMicOptions?.(micOptionsOf(s));
    if (root && (!prev || prev.theme !== s.theme))
      root.classList.toggle('dark', s.theme === 'dark');
    prev = { ...s };
  };

  const autoSwitch = (m: { inputs: readonly unknown[] }) => {
    const s = useSettings.getState();
    if (!s.inputSourceChosen && s.inputSource === 'keyboard' && m.inputs.length > 0)
      s.update({ inputSource: 'midi' });
  };

  apply(useSettings.getState());
  const unsubSettings = useSettings.subscribe(apply);
  let unsubMidi: (() => void) | null = null;
  const readMidi = deps.getMidiState;
  if (readMidi) {
    autoSwitch(readMidi());
    unsubMidi = deps.subscribeMidiState?.(() => autoSwitch(readMidi())) ?? null;
  }
  return () => {
    unsubSettings();
    unsubMidi?.();
    if (prev?.inputSource === 'mic') deps.stopMic?.();
  };
}
