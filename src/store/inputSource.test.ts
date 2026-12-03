import type { MicOptions } from '@/io';
import { bindSettingsEffects, micOptionsOf } from './effects';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  isKeyboardFallbackActive,
  migrateSettings,
  sanitizeSettings,
  useSettings,
} from './settings';

beforeEach(() => {
  useSettings.getState().reset();
  localStorage.clear();
});

function fakeDeps() {
  const calls: string[] = [];
  let midiListener: (() => void) | null = null;
  let inputs: { id: string; name: string }[] = [];
  const deps = {
    setVolume: () => undefined,
    setKeyboardFallback: (on: boolean) => calls.push(`kb:${on}`),
    selectMidiInput: () => undefined,
    startMic: (o: MicOptions) => calls.push(`start:${JSON.stringify(o)}`),
    stopMic: () => calls.push('stop'),
    setMicOptions: (o: MicOptions) => calls.push(`opts:${JSON.stringify(o)}`),
    getMidiState: () => ({ inputs }),
    subscribeMidiState: (l: () => void) => {
      midiListener = l;
      return () => {
        midiListener = null;
      };
    },
    root: null,
  };
  const plugMidi = () => {
    inputs = [{ id: 'k1', name: 'Keys' }];
    midiListener?.();
  };
  return { deps, calls, plugMidi };
}

describe('settings — input source & mic (T-106)', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      inputSource: 'keyboard',
      inputSourceChosen: false,
      micTuningCents: 0,
      micNoiseFloor: null,
      micChordThreshold: 0.75,
    });
  });

  it('sanitizes the new fields', () => {
    expect(
      sanitizeSettings({
        inputSource: 'mic',
        micTuningCents: 500,
        micNoiseFloor: 0.004,
        micChordThreshold: 0.1,
      }),
    ).toEqual({
      inputSource: 'mic',
      micTuningCents: 100,
      micNoiseFloor: 0.004,
      micChordThreshold: 0.3,
    });
    expect(sanitizeSettings({ inputSource: 'usb', micNoiseFloor: -1 })).toEqual({});
    expect(sanitizeSettings({ micNoiseFloor: null })).toEqual({ micNoiseFloor: null });
  });

  it('setInputSource marks an explicit choice', () => {
    useSettings.getState().setInputSource('touch');
    expect(useSettings.getState()).toMatchObject({
      inputSource: 'touch',
      inputSourceChosen: true,
    });
  });

  it('migrates v1 storage keeping the old keyboard-fallback behaviour', async () => {
    expect(migrateSettings({ keyboardFallback: true }, 1)).toMatchObject({
      inputSource: 'keyboard',
      inputSourceChosen: true,
    });
    expect(migrateSettings({ keyboardFallback: false }, 1)).toMatchObject({
      inputSource: 'midi',
    });
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ state: { keyCount: 61, keyboardFallback: false }, version: 1 }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({
      keyCount: 61,
      inputSource: 'midi',
      inputSourceChosen: true,
      micChordThreshold: 0.75,
    });
    expect(isKeyboardFallbackActive(useSettings.getState())).toBe(false);
  });

  it('keyboard fallback rule: source keyboard OR legacy toggle', () => {
    expect(isKeyboardFallbackActive({ inputSource: 'keyboard', keyboardFallback: false })).toBe(
      true,
    );
    expect(isKeyboardFallbackActive({ inputSource: 'mic', keyboardFallback: true })).toBe(true);
    expect(isKeyboardFallbackActive({ inputSource: 'midi', keyboardFallback: false })).toBe(false);
  });
});

describe('bindSettingsEffects — mic & auto MIDI (T-106)', () => {
  it('starts the mic with saved calibration, updates it, stops it when leaving mic', () => {
    const { deps, calls } = fakeDeps();
    const unbind = bindSettingsEffects(deps);
    calls.length = 0;
    const s = useSettings.getState();
    s.setMicTuningCents(-12);
    s.setInputSource('mic');
    expect(calls).toEqual(['kb:false', 'start:{"tuningCents":-12}']);
    s.setMicNoiseFloor(0.003);
    expect(calls.at(-1)).toBe('opts:{"tuningCents":-12,"noiseFloor":0.003}');
    s.setInputSource('midi');
    expect(calls.at(-1)).toBe('stop');
    s.setInputSource('mic');
    unbind();
    expect(calls.at(-1)).toBe('stop');
  });

  it('switches keyboard → midi when a device appears, unless the user chose', () => {
    const a = fakeDeps();
    const unbind = bindSettingsEffects(a.deps);
    expect(useSettings.getState().inputSource).toBe('keyboard');
    a.plugMidi();
    expect(useSettings.getState()).toMatchObject({ inputSource: 'midi', inputSourceChosen: false });
    unbind();

    useSettings.getState().reset();
    useSettings.getState().setInputSource('keyboard');
    const b = fakeDeps();
    const unbind2 = bindSettingsEffects(b.deps);
    b.plugMidi();
    expect(useSettings.getState().inputSource).toBe('keyboard');
    unbind2();
  });

  it('micOptionsOf omits an unmeasured noise floor', () => {
    expect(micOptionsOf({ micTuningCents: 3, micNoiseFloor: null })).toEqual({ tuningCents: 3 });
  });
});
