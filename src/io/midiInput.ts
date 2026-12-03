import { midiBus, type NoteBus } from './bus';
import type { NoteEvent, Unsubscribe } from './types';

export type MidiStatus = 'idle' | 'requesting' | 'ready' | 'denied' | 'unsupported';

export interface MidiInputInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
}

export interface MidiState {
  supported: boolean;
  status: MidiStatus;
  /** Chỉ thiết bị đang cắm. */
  inputs: MidiInputInfo[];
  /** null = nghe tất cả thiết bị đang cắm. */
  selectedId: string | null;
  error: string | null;
}

const STORAGE_KEY = 'pianoear.midi.selectedName';

/** Thông số chung, đọc không gây re-render (cập nhật mỗi event). */
export const midiStats = {
  /** performance.now() lúc xử lý − event.timeStamp (ms), event gần nhất. */
  lastLatencyMs: null as number | null,
  /** Danh sách độ trễ gần nhất (tối đa 50) để tính trung bình/max. */
  recentLatencies: [] as number[],
};

type StateListener = () => void;

let bus: NoteBus = midiBus;
let access: MIDIAccess | null = null;
let initPromise: Promise<MidiState> | null = null;
let state: MidiState = makeInitialState();
const stateListeners = new Set<StateListener>();
/** input id → listener đã gắn. */
const attached = new Map<string, { input: MIDIInput; listener: (e: Event) => void }>();
/** input id → nốt đang giữ trên thiết bị đó (để nhả khi rút dây). */
const pressedByInput = new Map<string, Set<number>>();
const sustainByInput = new Map<string, boolean>();
let selectedName: string | null = readStoredName();

function isSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

function makeInitialState(): MidiState {
  const supported = isSupported();
  return {
    supported,
    status: supported ? 'idle' : 'unsupported',
    inputs: [],
    selectedId: null,
    error: null,
  };
}

function readStoredName(): string | null {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function writeStoredName(name: string | null) {
  try {
    if (name === null) globalThis.localStorage?.removeItem(STORAGE_KEY);
    else globalThis.localStorage?.setItem(STORAGE_KEY, name);
  } catch {
    /* bỏ qua: private mode */
  }
}

function setState(patch: Partial<MidiState>) {
  state = { ...state, ...patch };
  for (const l of [...stateListeners]) l();
}

export function getMidiState(): MidiState {
  return state;
}

export function subscribeMidiState(listener: StateListener): Unsubscribe {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

/** Phân tích một message MIDI thô thành NoteEvent (null nếu không quan tâm). */
export function parseMidiMessage(
  data: ArrayLike<number>,
  time: number,
  inputId?: string,
): NoteEvent | null {
  const status = data[0];
  if (status === undefined || status >= 0xf0) return null; // system / realtime (clock, active sensing)
  const kind = status & 0xf0;
  const d1 = data[1] ?? 0;
  const d2 = data[2] ?? 0;
  const base = { time, source: 'midi' as const, ...(inputId !== undefined ? { inputId } : {}) };
  if (kind === 0x90 && d2 > 0) return { ...base, type: 'noteon', note: d1, velocity: d2 };
  if (kind === 0x80 || (kind === 0x90 && d2 === 0))
    return { ...base, type: 'noteoff', note: d1, velocity: d2 };
  if (kind === 0xb0 && d1 === 64) return { ...base, type: 'sustain', value: d2 >= 64 };
  return null;
}

function recordLatency(eventTimeStamp: number, now: number) {
  if (!(eventTimeStamp > 0)) return;
  const lat = Math.max(0, now - eventTimeStamp);
  midiStats.lastLatencyMs = lat;
  midiStats.recentLatencies.push(lat);
  if (midiStats.recentLatencies.length > 50) midiStats.recentLatencies.shift();
}

function handleMessage(input: MIDIInput, ev: Event) {
  if (state.selectedId !== null && state.selectedId !== input.id) return;
  const data = (ev as MIDIMessageEvent).data;
  if (!data) return;
  const now = performance.now();
  const ts = ev.timeStamp;
  const time = ts > 0 && ts <= now ? ts : now;
  const e = parseMidiMessage(data, time, input.id);
  if (!e) return;
  // Chỉ đo trễ với event có ích.
  recordLatency(ts, now);
  trackPerInput(input.id, e);
  bus.emit(e);
}

function trackPerInput(id: string, e: NoteEvent) {
  let set = pressedByInput.get(id);
  if (!set) {
    set = new Set();
    pressedByInput.set(id, set);
  }
  if (e.type === 'noteon' && e.note !== undefined) set.add(e.note);
  else if (e.type === 'noteoff' && e.note !== undefined) set.delete(e.note);
  else if (e.type === 'sustain') sustainByInput.set(id, e.value === true);
}

/** Nhả mọi nốt / pedal còn treo của một thiết bị (khi rút dây hoặc đổi thiết bị). */
function releaseInput(id: string) {
  const now = performance.now();
  const set = pressedByInput.get(id);
  if (set) {
    for (const note of set) {
      bus.emit({ type: 'noteoff', note, velocity: 0, time: now, source: 'midi', inputId: id });
    }
    set.clear();
  }
  if (sustainByInput.get(id)) {
    bus.emit({ type: 'sustain', value: false, time: now, source: 'midi', inputId: id });
    sustainByInput.set(id, false);
  }
}

function toInfo(input: MIDIInput): MidiInputInfo {
  return {
    id: input.id,
    name: input.name ?? 'MIDI input',
    manufacturer: input.manufacturer ?? '',
    state: input.state,
  };
}

/** Đồng bộ danh sách input, gắn/gỡ listener, xử lý tự nối lại thiết bị đã chọn. */
function syncInputs() {
  if (!access) return;
  const connected: MIDIInput[] = [];
  access.inputs.forEach((input) => {
    if (input.state === 'connected') connected.push(input);
  });

  // Gỡ input đã rút.
  for (const [id, entry] of [...attached]) {
    if (!connected.some((i) => i.id === id)) {
      entry.input.removeEventListener('midimessage', entry.listener);
      attached.delete(id);
      releaseInput(id);
    }
  }
  // Gắn input mới.
  for (const input of connected) {
    if (!attached.has(input.id)) {
      const listener = (ev: Event) => handleMessage(input, ev);
      input.addEventListener('midimessage', listener);
      attached.set(input.id, { input, listener });
    }
  }

  let selectedId = state.selectedId;
  if (selectedName !== null) {
    const stillThere = selectedId !== null && connected.some((i) => i.id === selectedId);
    if (!stillThere) {
      // Cắm lại: id có thể đổi, khớp theo tên.
      const byName = connected.find((i) => (i.name ?? '') === selectedName);
      selectedId = byName ? byName.id : null;
    }
  }
  // Giữ chọn theo tên khi thiết bị vắng mặt: selectedId = null → nghe tất cả (thường không có gì).
  setState({ inputs: connected.map(toInfo), selectedId });
}

const onStateChange = () => syncInputs();

/**
 * Xin quyền Web MIDI và bắt đầu nghe. Gọi nhiều lần an toàn (trả cùng promise).
 * Không cần React. Tự nối lại khi cắm/rút (statechange).
 */
export function initMidi(): Promise<MidiState> {
  if (initPromise) return initPromise;
  if (!isSupported()) {
    setState({ supported: false, status: 'unsupported' });
    return Promise.resolve(state);
  }
  setState({ status: 'requesting', error: null });
  initPromise = navigator
    .requestMIDIAccess({ sysex: false })
    .then((acc) => {
      access = acc;
      acc.addEventListener('statechange', onStateChange);
      setState({ status: 'ready' });
      syncInputs();
      return state;
    })
    .catch((err: unknown) => {
      initPromise = null; // cho phép thử lại
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      setState({ status: 'denied', error: msg });
      return state;
    });
  return initPromise;
}

/** Chọn thiết bị (null = tất cả). Lưu theo tên để tự chọn lại khi cắm lại. */
export function selectMidiInput(id: string | null) {
  const prev = state.selectedId;
  if (id === null) {
    selectedName = null;
  } else {
    const info = state.inputs.find((i) => i.id === id);
    selectedName = info ? info.name : null;
  }
  writeStoredName(selectedName);
  // Nhả nốt của các thiết bị không còn được nghe.
  for (const otherId of attached.keys()) {
    if (id !== null && otherId !== id && (prev === null || prev === otherId)) releaseInput(otherId);
  }
  setState({ selectedId: id });
}

/** Ngắt nghe MIDI (gỡ hết listener). */
export function disposeMidi() {
  for (const [id, entry] of attached) {
    entry.input.removeEventListener('midimessage', entry.listener);
    releaseInput(id);
  }
  attached.clear();
  access?.removeEventListener('statechange', onStateChange);
  access = null;
  initPromise = null;
}

/** Chỉ dùng trong test. */
export function _resetMidiForTests(opts: { bus?: NoteBus } = {}) {
  disposeMidi();
  bus = opts.bus ?? midiBus;
  pressedByInput.clear();
  sustainByInput.clear();
  selectedName = readStoredName();
  midiStats.lastLatencyMs = null;
  midiStats.recentLatencies = [];
  state = makeInitialState();
  stateListeners.clear();
}
