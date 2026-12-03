import { createNoteBus } from '../bus';
import {
  disableKeyboardFallback,
  enableKeyboardFallback,
  getKeyboardOctave,
  isEditableTarget,
  isKeyboardFallbackEnabled,
  isKeyboardFallbackSuspended,
  suspendKeyboardFallback,
  KEYBOARD_MAP,
  keyboardCodeToMidi,
} from '../keyboardFallback';
import type { NoteEvent } from '../types';

let bus: ReturnType<typeof createNoteBus>;
let events: NoteEvent[];

const key = (
  type: 'keydown' | 'keyup',
  code: string,
  init: KeyboardEventInit = {},
  target: EventTarget = window,
) =>
  target.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init }));
const notes = () => events.map((e) => [e.type, e.note]);

beforeEach(() => {
  bus = createNoteBus();
  events = [];
  bus.subscribe((e) => events.push(e));
  enableKeyboardFallback({ bus });
});
afterEach(() => {
  disableKeyboardFallback();
  document.body.innerHTML = '';
});

describe('keyboardFallback', () => {
  it('maps middle row to white keys C4..E5 and top row to black keys', () => {
    const whites = [
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyF',
      'KeyG',
      'KeyH',
      'KeyJ',
      'KeyK',
      'KeyL',
      'Semicolon',
    ];
    whites.forEach((c) => key('keydown', c));
    expect(events.map((e) => e.note)).toEqual([60, 62, 64, 65, 67, 69, 71, 72, 74, 76]);
    events.length = 0;
    ['KeyW', 'KeyE', 'KeyT', 'KeyY', 'KeyU', 'KeyO', 'KeyP'].forEach((c) => key('keydown', c));
    expect(events.map((e) => e.note)).toEqual([61, 63, 66, 68, 70, 73, 75]);
    expect(events.every((e) => e.source === 'keyboard' && e.type === 'noteon')).toBe(true);
    expect(KEYBOARD_MAP).toHaveLength(17);
  });

  it('emits noteoff on keyup and ignores auto-repeat', () => {
    key('keydown', 'KeyA');
    key('keydown', 'KeyA', { repeat: true });
    key('keyup', 'KeyA');
    key('keyup', 'KeyA');
    expect(notes()).toEqual([
      ['noteon', 60],
      ['noteoff', 60],
    ]);
  });

  it('Z/X shift octave; keyup releases the note that was pressed', () => {
    key('keydown', 'KeyA');
    key('keydown', 'KeyX');
    expect(getKeyboardOctave()).toBe(5);
    key('keyup', 'KeyA');
    key('keydown', 'KeyA');
    key('keydown', 'KeyZ');
    key('keydown', 'KeyZ');
    key('keydown', 'KeyS');
    expect(notes()).toEqual([
      ['noteon', 60],
      ['noteoff', 60],
      ['noteon', 72],
      ['noteon', 50],
    ]);
    expect(keyboardCodeToMidi('KeyA')).toBe(48);
    expect(keyboardCodeToMidi('KeyQ')).toBeNull();
  });

  it('clamps octave range', () => {
    for (let i = 0; i < 10; i++) key('keydown', 'KeyX');
    expect(getKeyboardOctave()).toBe(7);
    for (let i = 0; i < 10; i++) key('keydown', 'KeyZ');
    expect(getKeyboardOctave()).toBe(1);
  });

  it('ignores keys typed into input/textarea/contenteditable', () => {
    const input = document.createElement('input');
    const ta = document.createElement('textarea');
    const ce = document.createElement('div');
    ce.setAttribute('contenteditable', 'true');
    document.body.append(input, ta, ce);
    key('keydown', 'KeyA', {}, input);
    key('keydown', 'KeyS', {}, ta);
    key('keydown', 'KeyD', {}, ce);
    expect(events).toHaveLength(0);
    key('keydown', 'KeyF', {}, document.body);
    expect(notes()).toEqual([['noteon', 65]]);
  });

  it('BUG-005: text-entry inputs block notes, checkbox/radio/range/button do not', () => {
    const typed = ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'bogus'];
    for (const type of typed) {
      const el = document.createElement('input');
      el.setAttribute('type', type);
      document.body.append(el);
      expect(isEditableTarget(el)).toBe(true);
    }
    const sel = document.createElement('select');
    document.body.append(sel);
    expect(isEditableTarget(sel)).toBe(true);

    const nonText = ['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color'];
    nonText.forEach((type, i) => {
      const el = document.createElement('input');
      el.setAttribute('type', type);
      document.body.append(el);
      expect(isEditableTarget(el)).toBe(false);
      key('keydown', 'KeyA', {}, el);
      key('keyup', 'KeyA', {}, el);
      expect(events).toHaveLength((i + 1) * 2);
    });
    const btn = document.createElement('button');
    expect(isEditableTarget(btn)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('ignores modifier shortcuts and unmapped keys', () => {
    key('keydown', 'KeyA', { ctrlKey: true });
    key('keydown', 'KeyQ');
    key('keydown', 'Digit1');
    expect(events).toHaveLength(0);
  });

  it('releases held notes on window blur and on disable', () => {
    key('keydown', 'KeyA');
    key('keydown', 'KeyD');
    window.dispatchEvent(new Event('blur'));
    expect(notes().slice(2)).toEqual([
      ['noteoff', 60],
      ['noteoff', 64],
    ]);
    key('keydown', 'KeyG');
    disableKeyboardFallback();
    expect(notes().at(-1)).toEqual(['noteoff', 67]);
    expect(isKeyboardFallbackEnabled()).toBe(false);
    events.length = 0;
    key('keydown', 'KeyA');
    expect(events).toHaveLength(0);
  });

  it('notifies octave changes and honours options', () => {
    disableKeyboardFallback();
    const onOctaveChange = vi.fn();
    enableKeyboardFallback({ bus, octave: 3, velocity: 50, onOctaveChange });
    key('keydown', 'KeyA');
    expect(events.at(-1)).toMatchObject({ note: 48, velocity: 50 });
    key('keydown', 'KeyX');
    expect(onOctaveChange).toHaveBeenCalledWith(4);
  });
});

describe('suspendKeyboardFallback (BUG-015)', () => {
  it('ignores keys while suspended and releases held notes on suspend', () => {
    key('keydown', 'KeyA');
    const resume = suspendKeyboardFallback();
    expect(isKeyboardFallbackSuspended()).toBe(true);
    expect(notes()).toEqual([
      ['noteon', 60],
      ['noteoff', 60],
    ]);
    events.length = 0;
    key('keyup', 'KeyA');
    key('keydown', 'KeyD');
    key('keydown', 'KeyX');
    expect(events).toEqual([]);
    expect(getKeyboardOctave()).toBe(4);
    resume();
    expect(isKeyboardFallbackSuspended()).toBe(false);
    key('keydown', 'KeyD');
    expect(notes()).toEqual([['noteon', 64]]);
  });

  it('is ref-counted and resume is idempotent', () => {
    const r1 = suspendKeyboardFallback();
    const r2 = suspendKeyboardFallback();
    r1();
    r1();
    key('keydown', 'KeyA');
    expect(events).toEqual([]);
    expect(isKeyboardFallbackSuspended()).toBe(true);
    r2();
    key('keydown', 'KeyA');
    expect(notes()).toEqual([['noteon', 60]]);
  });

  it('suspension persists across re-enable', () => {
    const resume = suspendKeyboardFallback();
    enableKeyboardFallback({ bus });
    key('keydown', 'KeyA');
    expect(events).toEqual([]);
    resume();
    key('keydown', 'KeyA');
    expect(notes()).toEqual([['noteon', 60]]);
  });

  it('ignores keydown already defaultPrevented by a page shortcut', () => {
    const shortcut = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', shortcut, { capture: true });
    try {
      key('keydown', 'KeyD');
      expect(events).toEqual([]);
    } finally {
      window.removeEventListener('keydown', shortcut, { capture: true });
    }
    key('keydown', 'KeyD');
    expect(notes()).toEqual([['noteon', 64]]);
  });
});
