import { disableKeyboardFallback, enableKeyboardFallback, selectMidiInput, setVolume } from '@/io';
import { useSettings, type SettingsData } from './settings';

/** Side effects the settings drive (injectable for tests). */
export interface SettingsEffectDeps {
  setVolume(v: number): void;
  setKeyboardFallback(on: boolean): void;
  selectMidiInput(id: string | null): void;
  /** Element receiving the `.dark` class (default document.documentElement). */
  root?: HTMLElement | null;
}

const defaultDeps: SettingsEffectDeps = {
  setVolume,
  setKeyboardFallback: (on) => (on ? enableKeyboardFallback() : disableKeyboardFallback()),
  selectMidiInput: (id) => {
    selectMidiInput(id);
  },
};

/**
 * Applies settings to io/DOM now and whenever they change: volume, keyboard fallback, MIDI input,
 * `.dark` class on <html>. Call once from the app shell; returns an unsubscribe function.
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
    if (!prev || prev.keyboardFallback !== s.keyboardFallback)
      deps.setKeyboardFallback(s.keyboardFallback);
    if (!prev || prev.midiInputId !== s.midiInputId) deps.selectMidiInput(s.midiInputId);
    if (root && (!prev || prev.theme !== s.theme))
      root.classList.toggle('dark', s.theme === 'dark');
    prev = { ...s };
  };
  apply(useSettings.getState());
  return useSettings.subscribe(apply);
}
