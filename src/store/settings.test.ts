import { bindSettingsEffects } from './effects';
import {
  DEFAULT_SETTINGS,
  KEY_RANGES,
  SETTINGS_STORAGE_KEY,
  keyRangeOf,
  sanitizeSettings,
  useSettings,
} from './settings';

beforeEach(() => {
  useSettings.getState().reset();
});

describe('settings store', () => {
  it('has the documented defaults', () => {
    expect(useSettings.getState()).toMatchObject({
      keyCount: 76,
      theme: 'dark',
      captureWindowMs: 120,
      keyboardFallback: false,
      showNoteNames: false,
      preferredKeys: [],
    });
  });

  it('setters validate and clamp', () => {
    const s = useSettings.getState();
    s.setCaptureWindowMs(5);
    expect(useSettings.getState().captureWindowMs).toBe(40);
    s.setCaptureWindowMs(150.6);
    expect(useSettings.getState().captureWindowMs).toBe(151);
    s.setVolume(3);
    expect(useSettings.getState().volume).toBe(1);
    s.setPreferredKeys(['C', 'C', 'Eb']);
    expect(useSettings.getState().preferredKeys).toEqual(['C', 'Eb']);
    s.toggleTheme();
    expect(useSettings.getState().theme).toBe('light');
    s.setKeyCount(88);
    expect(keyRangeOf(useSettings.getState().keyCount)).toEqual({ low: 21, high: 108 });
    expect(KEY_RANGES[61].high - KEY_RANGES[61].low + 1).toBe(61);
    expect(KEY_RANGES[76].high - KEY_RANGES[76].low + 1).toBe(76);
  });

  it('persists to localStorage without actions', () => {
    useSettings.getState().update({ keyCount: 61, showNoteNames: true });
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}') as { state: Record<string, unknown>; version: number };
    expect(parsed.version).toBe(2);
    expect(parsed.state).toMatchObject({ keyCount: 61, showNoteNames: true });
    expect(parsed.state).not.toHaveProperty('update');
  });

  it('rehydrates and drops invalid stored values', async () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        state: { keyCount: 77, theme: 'light', volume: 'loud', preferredKeys: ['C', 'H'] },
        version: 1,
      }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({
      keyCount: DEFAULT_SETTINGS.keyCount,
      theme: 'light',
      volume: DEFAULT_SETTINGS.volume,
      preferredKeys: ['C'],
    });
  });

  it('sanitizeSettings ignores junk', () => {
    expect(
      sanitizeSettings({ captureWindowMs: Number.NaN, theme: 'blue', midiInputId: 3 }),
    ).toEqual({});
  });
});

describe('bindSettingsEffects', () => {
  it('applies settings now and on change only', () => {
    const calls: string[] = [];
    const root = document.createElement('div');
    const unbind = bindSettingsEffects({
      setVolume: (v) => calls.push(`vol:${v}`),
      setKeyboardFallback: (on) => calls.push(`kb:${on}`),
      selectMidiInput: (id) => calls.push(`in:${id}`),
      root,
    });
    // default source 'keyboard' → keyboard fallback on (T-106)
    expect(calls).toEqual(['vol:0.8', 'kb:true', 'in:null']);
    expect(root.classList.contains('dark')).toBe(true);
    useSettings.getState().setTheme('light');
    expect(root.classList.contains('dark')).toBe(false);
    useSettings.getState().setInputSource('midi');
    useSettings.getState().setKeyboardFallback(true);
    expect(calls).toEqual(['vol:0.8', 'kb:true', 'in:null', 'kb:false', 'kb:true']);
    unbind();
    useSettings.getState().setVolume(0.1);
    expect(calls).toHaveLength(5);
  });
});
