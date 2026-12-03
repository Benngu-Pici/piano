import { createNoteBus } from '../bus';
import {
  _resetMidiForTests,
  getMidiState,
  initMidi,
  midiStats,
  parseMidiMessage,
  selectMidiInput,
} from '../midiInput';
import type { NoteEvent } from '../types';

class FakeInput extends EventTarget {
  state: 'connected' | 'disconnected' = 'connected';
  constructor(
    public id: string,
    public name: string,
    public manufacturer = 'Fake',
  ) {
    super();
  }
  send(bytes: number[], timeStamp?: number) {
    const ev = new Event('midimessage');
    Object.defineProperty(ev, 'data', { value: new Uint8Array(bytes) });
    if (timeStamp !== undefined) Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
    this.dispatchEvent(ev);
  }
}

class FakeAccess extends EventTarget {
  inputs = new Map<string, FakeInput>();
  outputs = new Map();
  sysexEnabled = false;
  add(input: FakeInput) {
    this.inputs.set(input.id, input);
    this.dispatchEvent(new Event('statechange'));
  }
  unplug(id: string) {
    const i = this.inputs.get(id);
    if (i) i.state = 'disconnected';
    this.dispatchEvent(new Event('statechange'));
  }
  remove(id: string) {
    this.inputs.delete(id);
    this.dispatchEvent(new Event('statechange'));
  }
}

let access: FakeAccess;
let events: NoteEvent[];
let bus: ReturnType<typeof createNoteBus>;

function installMidi(impl?: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    writable: true,
    value: vi.fn(impl ?? (() => Promise.resolve(access))),
  });
}

// Node ≥ 25 có localStorage riêng (undefined khi thiếu --localstorage-file) che mất của jsdom.
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  access = new FakeAccess();
  installMidi();
  bus = createNoteBus();
  events = [];
  bus.subscribe((e) => events.push(e));
  _resetMidiForTests({ bus });
});

afterEach(() => {
  _resetMidiForTests();
  vi.unstubAllGlobals();
  delete (navigator as { requestMIDIAccess?: unknown }).requestMIDIAccess;
});

describe('parseMidiMessage', () => {
  it('parses note on/off/sustain on any channel and ignores realtime', () => {
    expect(parseMidiMessage([0x93, 60, 100], 5)).toMatchObject({
      type: 'noteon',
      note: 60,
      velocity: 100,
      time: 5,
    });
    expect(parseMidiMessage([0x90, 60, 0], 5)).toMatchObject({ type: 'noteoff', note: 60 });
    expect(parseMidiMessage([0x81, 61, 40], 5)).toMatchObject({ type: 'noteoff', note: 61 });
    expect(parseMidiMessage([0xb0, 64, 127], 5)).toMatchObject({ type: 'sustain', value: true });
    expect(parseMidiMessage([0xb0, 64, 10], 5)).toMatchObject({ type: 'sustain', value: false });
    expect(parseMidiMessage([0xb0, 1, 10], 5)).toBeNull();
    expect(parseMidiMessage([0xfe], 5)).toBeNull();
    expect(parseMidiMessage([0xf8], 5)).toBeNull();
    expect(parseMidiMessage([], 5)).toBeNull();
  });
});

describe('initMidi', () => {
  it('reports unsupported when Web MIDI missing', async () => {
    delete (navigator as { requestMIDIAccess?: unknown }).requestMIDIAccess;
    _resetMidiForTests({ bus });
    const s = await initMidi();
    expect(s.status).toBe('unsupported');
    expect(s.supported).toBe(false);
  });

  it('reports denied when permission rejected, and can retry', async () => {
    installMidi(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const s = await initMidi();
    expect(s.status).toBe('denied');
    expect(s.error).toContain('NotAllowedError');
    installMidi();
    expect((await initMidi()).status).toBe('ready');
  });

  it('lists inputs and emits note events onto the bus', async () => {
    const kb = new FakeInput('in-1', 'Roland FP');
    access.inputs.set(kb.id, kb);
    const p = initMidi();
    expect(getMidiState().status).toBe('requesting');
    await p;
    expect(initMidi()).toBe(p);
    expect(getMidiState().status).toBe('ready');
    expect(getMidiState().inputs).toEqual([
      { id: 'in-1', name: 'Roland FP', manufacturer: 'Fake', state: 'connected' },
    ]);
    kb.send([0x90, 60, 80]);
    kb.send([0xfe]); // active sensing ignored
    kb.send([0x80, 60, 0]);
    expect(events.map((e) => [e.type, e.note, e.source, e.inputId])).toEqual([
      ['noteon', 60, 'midi', 'in-1'],
      ['noteoff', 60, 'midi', 'in-1'],
    ]);
  });

  it('records latency from event.timeStamp', async () => {
    const kb = new FakeInput('in-1', 'K');
    access.inputs.set(kb.id, kb);
    await initMidi();
    const now = performance.now();
    kb.send([0x90, 60, 80], now - 3);
    expect(midiStats.lastLatencyMs).not.toBeNull();
    expect(midiStats.lastLatencyMs!).toBeGreaterThanOrEqual(3);
    expect(midiStats.lastLatencyMs!).toBeLessThan(50);
    expect(events[0]!.time).toBeCloseTo(now - 3, 5);
  });

  it('attaches hot-plugged inputs and releases stuck notes on unplug', async () => {
    await initMidi();
    expect(getMidiState().inputs).toHaveLength(0);
    const kb = new FakeInput('in-1', 'K');
    access.add(kb);
    expect(getMidiState().inputs).toHaveLength(1);
    kb.send([0x90, 60, 80]);
    kb.send([0x90, 64, 80]);
    kb.send([0xb0, 64, 127]);
    events.length = 0;
    access.unplug('in-1');
    expect(getMidiState().inputs).toHaveLength(0);
    expect(events.map((e) => [e.type, e.note ?? e.value])).toEqual([
      ['noteoff', 60],
      ['noteoff', 64],
      ['sustain', false],
    ]);
    events.length = 0;
    kb.send([0x90, 62, 80]); // listener removed
    expect(events).toHaveLength(0);
  });

  it('auto-reconnects to the selected device by name even with a new id', async () => {
    const a = new FakeInput('a', 'Yamaha P-45');
    const b = new FakeInput('b', 'Other');
    access.inputs.set(a.id, a);
    access.inputs.set(b.id, b);
    await initMidi();
    selectMidiInput('a');
    expect(getMidiState().selectedId).toBe('a');
    b.send([0x90, 70, 80]);
    expect(events).toHaveLength(0); // filtered
    access.remove('a');
    const a2 = new FakeInput('a-2', 'Yamaha P-45');
    access.add(a2);
    expect(getMidiState().selectedId).toBe('a-2');
    a2.send([0x90, 60, 80]);
    expect(events.map((e) => e.note)).toEqual([60]);
    expect(localStorage.getItem('pianoear.midi.selectedName')).toBe('Yamaha P-45');
  });

  it('restores the stored device on a fresh init', async () => {
    localStorage.setItem('pianoear.midi.selectedName', 'Yamaha P-45');
    _resetMidiForTests({ bus });
    access.inputs.set('x', new FakeInput('x', 'Other'));
    access.inputs.set('y', new FakeInput('y', 'Yamaha P-45'));
    await initMidi();
    expect(getMidiState().selectedId).toBe('y');
  });

  it('selecting a device releases notes held on others; null listens to all', async () => {
    const a = new FakeInput('a', 'A');
    const b = new FakeInput('b', 'B');
    access.inputs.set(a.id, a);
    access.inputs.set(b.id, b);
    await initMidi();
    b.send([0x90, 50, 80]);
    events.length = 0;
    selectMidiInput('a');
    expect(events.map((e) => [e.type, e.note])).toEqual([['noteoff', 50]]);
    selectMidiInput(null);
    events.length = 0;
    a.send([0x90, 60, 80]);
    b.send([0x90, 61, 80]);
    expect(events.map((e) => e.note)).toEqual([60, 61]);
  });
});
