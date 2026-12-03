import { isAppAudioActive } from '../appAudioActivity';
import { getAudioContext } from '../audio';
import { midiBus, type NoteBus } from '../bus';
import type { Unsubscribe } from '../types';
import { estimateNoiseFloor, estimateTuningCents } from './calibration';
import { chromaFromSpectrum, magnitudeSpectrum, type Chroma } from './chroma';
import {
  createMicTracker,
  DEFAULT_TRACKER_OPTIONS,
  type MicFrame,
  type MicTracker,
  type MicTrackerOptions,
} from './tracker';

export type MicStatus = 'idle' | 'requesting' | 'running' | 'denied' | 'unsupported' | 'error';
export type MicMode = 'worklet' | 'analyser';
export type MicCalibration = 'noise' | 'tuning' | null;

export interface MicOptions extends Partial<Omit<MicTrackerOptions, 'isSuppressed'>> {
  /** deviceId của micro (MediaDeviceInfo). Mặc định: micro mặc định. */
  deviceId?: string;
  /** Dùng AudioWorklet (bước nhảy chính xác). Mặc định true; lỗi → tự lùi về AnalyserNode + timer. */
  useWorklet?: boolean;
  /** Bước nhảy giữa hai khung phân tích (ms). Mặc định 10. */
  hopMs?: number;
  /** Cửa sổ dò cao độ (mẫu). Mặc định 2048 (~43 ms @ 48 kHz). */
  pitchWindow?: number;
  /** Cửa sổ FFT cho chroma (mẫu, lũy thừa 2). Mặc định 8192. */
  chromaWindow?: number;
  /** Chu kỳ phát chroma (ms). Mặc định 50 (~20 Hz). */
  chromaIntervalMs?: number;
  /** Không phát event khi app đang phát âm thanh (+150 ms). Mặc định true. */
  muteWhileAppPlays?: boolean;
  /** Bus nhận event. Mặc định midiBus. */
  bus?: NoteBus;
}

export interface MicState {
  status: MicStatus;
  error: string | null;
  mode: MicMode | null;
  sampleRate: number | null;
  /** Nốt đang bật (đã phát noteon). */
  note: number | null;
  /** Nốt gần nhất của khung mới nhất (chưa chắc đã ổn định). */
  pitchNote: number | null;
  freq: number | null;
  /** Lệch cent so với `pitchNote` (đã trừ tuningCents). */
  cents: number | null;
  clarity: number | null;
  /** RMS tuyến tính 0..1 và dBFS. */
  level: number;
  levelDb: number;
  /** true khi đang tạm tắt vì app phát âm thanh. */
  suppressed: boolean;
  tuningCents: number;
  noiseFloor: number;
  calibrating: MicCalibration;
}

export interface MicChromaFrame {
  /** Chroma 12 pitch class (0 = C), max = 1. */
  chroma: Chroma;
  rms: number;
  time: number;
  /** true → app đang phát âm thanh, nên bỏ qua khung này khi chấm. */
  suppressed: boolean;
}

export interface TuningResult {
  /** Độ lệch so với A440 (cent). Lưu vào settings rồi truyền lại qua `startMic({ tuningCents })`. */
  cents: number;
  frames: number;
}

export interface CalibrateOptions {
  durationMs?: number;
  /** Áp ngay kết quả cho phiên micro đang chạy. Mặc định true. */
  apply?: boolean;
}

const WORKLET_NAME = 'pianoear-mic-tap';
const WORKLET_SRC = `class P extends AudioWorkletProcessor{constructor(o){super();this.h=(o&&o.processorOptions&&o.processorOptions.hop)||480;this.b=new Float32Array(this.h);this.n=0;}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===this.h){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(this.h);this.n=0;}}}return true;}}registerProcessor('${WORKLET_NAME}',P);`;
const STATE_THROTTLE_MS = 66;

const INITIAL: MicState = {
  status: 'idle',
  error: null,
  mode: null,
  sampleRate: null,
  note: null,
  pitchNote: null,
  freq: null,
  cents: null,
  clarity: null,
  level: 0,
  levelDb: -Infinity,
  suppressed: false,
  tuningCents: 0,
  noiseFloor: DEFAULT_TRACKER_OPTIONS.noiseFloor,
  calibrating: null,
};

interface Session {
  ctx: AudioContext;
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  nodes: AudioNode[];
  timer: ReturnType<typeof setInterval> | null;
  worklet: AudioWorkletNode | null;
  analyser: AnalyserNode | null;
  ring: Float32Array;
  writePos: number;
  full: Float32Array<ArrayBuffer>;
  tracker: MicTracker;
  pitchWindow: number;
  chromaIntervalMs: number;
  lastChroma: number;
}

let state: MicState = INITIAL;
let session: Session | null = null;
let starting: Promise<MicState> | null = null;
let lastNotify = 0;
const stateListeners = new Set<(s: MicState) => void>();
const chromaListeners = new Set<(f: MicChromaFrame) => void>();
const collectors = new Set<{ onFrame: (f: MicFrame) => void; cancel: (err: Error) => void }>();
let latestChroma: MicChromaFrame | null = null;
/** Tùy chọn được nhớ giữa các lần start (tuningCents, noiseFloor…). */
let saved: MicOptions = {};

function publish(patch: Partial<MicState>) {
  state = { ...state, ...patch };
  lastNotify = performance.now();
  for (const l of [...stateListeners]) l(state);
}

export function getMicState(): MicState {
  return state;
}

/** Nhận trạng thái micro (tối đa ~15 lần/giây cho mức âm; ngay lập tức khi đổi nốt/trạng thái). */
export function subscribeMicState(listener: (s: MicState) => void): Unsubscribe {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function errorName(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'name' in err) {
    const n = (err as { name: unknown }).name;
    if (typeof n === 'string') return n;
  }
  return '';
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function trackerOptions(o: MicOptions): Partial<MicTrackerOptions> {
  const out: Partial<MicTrackerOptions> = {};
  const keys: (keyof Omit<MicTrackerOptions, 'isSuppressed'>)[] = [
    'tuningCents',
    'noiseFloor',
    'noiseMargin',
    'minRms',
    'minClarity',
    'stableFrames',
    'releaseFrames',
    'onsetRatio',
    'onsetLookback',
    'onsetRefractory',
    'minFreq',
    'maxFreq',
  ];
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function readWindow(s: Session) {
  if (s.analyser) {
    s.analyser.getFloatTimeDomainData(s.full);
    return;
  }
  const n = s.ring.length;
  for (let i = 0; i < n; i++) s.full[i] = s.ring[(s.writePos + i) % n]!;
}

function tick(s: Session) {
  if (session !== s) return;
  const now = performance.now();
  readWindow(s);
  const pitchBuf = s.full.subarray(s.full.length - s.pitchWindow);
  const frame = s.tracker.process(pitchBuf, s.ctx.sampleRate, now);
  for (const c of [...collectors]) c.onFrame(frame);

  const patch: Partial<MicState> = {
    note: frame.active,
    pitchNote: frame.pitchNote,
    freq: frame.pitchNote === null ? null : (frame.pitch?.freq ?? null),
    cents: frame.cents,
    clarity: frame.pitch?.clarity ?? null,
    level: frame.rms,
    levelDb: 20 * Math.log10(Math.max(frame.rms, 1e-9)),
    suppressed: frame.suppressed,
  };
  if (
    frame.active !== state.note ||
    frame.suppressed !== state.suppressed ||
    now - lastNotify >= STATE_THROTTLE_MS
  ) {
    publish(patch);
  }

  if (chromaListeners.size > 0 && now - s.lastChroma >= s.chromaIntervalMs) {
    s.lastChroma = now;
    const chroma = chromaFromSpectrum(magnitudeSpectrum(s.full), s.ctx.sampleRate, s.full.length, {
      tuningCents: s.tracker.getOptions().tuningCents,
    });
    latestChroma = { chroma, rms: frame.rms, time: now, suppressed: frame.suppressed };
    for (const l of [...chromaListeners]) l(latestChroma);
  }
}

async function setupWorklet(s: Session, hop: number): Promise<boolean> {
  const { ctx } = s;
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
  try {
    const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'text/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const node = new AudioWorkletNode(ctx, WORKLET_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { hop },
    });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const chunk = e.data;
      const n = s.ring.length;
      for (let i = 0; i < chunk.length; i++) {
        s.ring[s.writePos] = chunk[i]!;
        s.writePos = (s.writePos + 1) % n;
      }
      tick(s);
    };
    // Node phải nối tới destination để được "kéo" xử lý; gain 0 → không ra loa.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    s.source.connect(node);
    node.connect(sink);
    sink.connect(ctx.destination);
    s.worklet = node;
    s.nodes.push(node, sink);
    return true;
  } catch (err) {
    console.warn('[mic] AudioWorklet lỗi, dùng AnalyserNode', err);
    return false;
  }
}

function setupAnalyser(s: Session, hopMs: number) {
  const analyser = s.ctx.createAnalyser();
  analyser.fftSize = s.full.length;
  analyser.smoothingTimeConstant = 0;
  s.source.connect(analyser);
  s.analyser = analyser;
  s.nodes.push(analyser);
  s.timer = setInterval(() => tick(s), hopMs);
}

/**
 * Bật micro: xin quyền (tắt echoCancellation/noiseSuppression/autoGainControl để giữ nguyên
 * tiếng đàn), phân tích mỗi ~10 ms và phát noteon/noteoff (source 'mic') vào midiBus.
 * Gọi sau thao tác người dùng (cần resume AudioContext).
 */
export function startMic(opts: MicOptions = {}): Promise<MicState> {
  saved = { ...saved, ...opts };
  if (session) {
    setMicOptions(opts);
    return Promise.resolve(state);
  }
  if (starting) return starting;
  starting = doStart(saved).finally(() => {
    starting = null;
  });
  return starting;
}

async function doStart(o: MicOptions): Promise<MicState> {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!md || typeof md.getUserMedia !== 'function') {
    publish({ status: 'unsupported', error: null });
    return state;
  }
  publish({ status: 'requesting', error: null });
  let stream: MediaStream;
  try {
    stream = await md.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
        ...(o.deviceId ? { deviceId: { exact: o.deviceId } } : {}),
      },
    });
  } catch (err) {
    const name = errorName(err);
    const denied = name === 'NotAllowedError' || name === 'SecurityError';
    publish({ status: denied ? 'denied' : 'error', error: denied ? null : errorMessage(err) });
    return state;
  }
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        /* sẽ resume ở gesture sau */
      }
    }
    const chromaWindow = o.chromaWindow ?? 8192;
    const pitchWindow = Math.min(o.pitchWindow ?? 2048, chromaWindow);
    const hopMs = o.hopMs ?? 10;
    const muted = o.muteWhileAppPlays ?? true;
    const s: Session = {
      ctx,
      stream,
      source: ctx.createMediaStreamSource(stream),
      nodes: [],
      timer: null,
      worklet: null,
      analyser: null,
      ring: new Float32Array(chromaWindow),
      writePos: 0,
      full: new Float32Array(chromaWindow),
      tracker: createMicTracker((e) => (o.bus ?? midiBus).emit(e), {
        ...trackerOptions(o),
        isSuppressed: muted ? () => isAppAudioActive() : () => false,
      }),
      pitchWindow,
      chromaIntervalMs: o.chromaIntervalMs ?? 50,
      lastChroma: -Infinity,
    };
    session = s;
    let mode: MicMode = 'worklet';
    const useWorklet = o.useWorklet ?? true;
    if (!useWorklet || !(await setupWorklet(s, Math.round((ctx.sampleRate * hopMs) / 1000)))) {
      mode = 'analyser';
      setupAnalyser(s, hopMs);
    }
    const t = s.tracker.getOptions();
    publish({
      status: 'running',
      error: null,
      mode,
      sampleRate: ctx.sampleRate,
      tuningCents: t.tuningCents,
      noiseFloor: t.noiseFloor,
    });
  } catch (err) {
    for (const tr of stream.getTracks()) tr.stop();
    session = null;
    publish({ status: 'error', error: errorMessage(err) });
  }
  return state;
}

/** Tắt micro, nhả nốt đang bật (noteoff), hủy các phép đo đang chạy. */
export function stopMic(): void {
  const s = session;
  if (!s) return;
  session = null;
  if (s.timer !== null) clearInterval(s.timer);
  if (s.worklet) s.worklet.port.onmessage = null;
  try {
    s.source.disconnect();
  } catch {
    /* đã ngắt */
  }
  for (const n of s.nodes) {
    try {
      n.disconnect();
    } catch {
      /* đã ngắt */
    }
  }
  for (const tr of s.stream.getTracks()) tr.stop();
  s.tracker.reset(performance.now());
  for (const c of [...collectors]) c.cancel(new Error('mic stopped'));
  collectors.clear();
  latestChroma = null;
  publish({
    ...INITIAL,
    tuningCents: state.tuningCents,
    noiseFloor: state.noiseFloor,
  });
}

/** Đổi tùy chọn khi đang chạy (tuningCents, noiseFloor, ngưỡng…). Được nhớ cho lần start sau. */
export function setMicOptions(opts: MicOptions): void {
  saved = { ...saved, ...opts };
  const t = trackerOptions(opts);
  session?.tracker.setOptions(t);
  const patch: Partial<MicState> = {};
  if (t.tuningCents !== undefined) patch.tuningCents = t.tuningCents;
  if (t.noiseFloor !== undefined) patch.noiseFloor = t.noiseFloor;
  if (Object.keys(patch).length) publish(patch);
}

function collect<T>(
  kind: Exclude<MicCalibration, null>,
  durationMs: number,
  onFrame: (f: MicFrame) => void,
  finish: () => T,
): Promise<T> {
  if (!session) return Promise.reject(new Error('mic not running'));
  if (state.calibrating) return Promise.reject(new Error('calibration in progress'));
  publish({ calibrating: kind });
  return new Promise<T>((resolve, reject) => {
    const entry = {
      onFrame,
      cancel: (err: Error) => {
        clearTimeout(timer);
        collectors.delete(entry);
        publish({ calibrating: null });
        reject(err);
      },
    };
    const timer = setTimeout(() => {
      collectors.delete(entry);
      const result = finish();
      publish({ calibrating: null });
      resolve(result);
    }, durationMs);
    collectors.add(entry);
  });
}

/**
 * Đo nhiễu nền: người dùng giữ im lặng ~1 giây. Trả RMS (tuyến tính) để caller lưu vào settings
 * và truyền lại qua `startMic({ noiseFloor })`.
 */
export function measureNoiseFloor(opts: CalibrateOptions = {}): Promise<number> {
  const values: number[] = [];
  return collect(
    'noise',
    opts.durationMs ?? 1000,
    (f) => {
      if (!f.suppressed) values.push(f.rms);
    },
    () => {
      const floor = estimateNoiseFloor(values);
      if (opts.apply ?? true) setMicOptions({ noiseFloor: floor });
      return floor;
    },
  );
}

/**
 * Chỉnh dây chuẩn: người dùng đánh vài nốt (đơn) trong ~2 giây. Trả trung vị độ lệch cent so
 * với A440, hoặc null nếu nghe không đủ (< 10 khung rõ cao độ).
 */
export function calibrateTuning(
  opts: CalibrateOptions & { minFrames?: number } = {},
): Promise<TuningResult | null> {
  const freqs: number[] = [];
  return collect(
    'tuning',
    opts.durationMs ?? 2000,
    (f) => {
      if (!f.suppressed && f.pitch && f.pitch.clarity >= 0.9) freqs.push(f.pitch.freq);
    },
    () => {
      const cents = estimateTuningCents(freqs, opts.minFrames ?? 10);
      if (cents === null) return null;
      if (opts.apply ?? true) setMicOptions({ tuningCents: cents });
      return { cents, frames: freqs.length };
    },
  );
}

/** Nhận chroma theo khung (~20 Hz) khi micro đang chạy — để chấm hợp âm trên đàn cơ. */
export function subscribeMicChroma(listener: (f: MicChromaFrame) => void): Unsubscribe {
  chromaListeners.add(listener);
  return () => {
    chromaListeners.delete(listener);
  };
}

export const micChroma = {
  subscribe: subscribeMicChroma,
  /** Khung chroma mới nhất (null nếu chưa có / micro tắt). */
  getLatest: (): MicChromaFrame | null => latestChroma,
};

/** Chỉ dùng trong test. */
export function _resetMicForTests(): void {
  stopMic();
  state = INITIAL;
  saved = {};
  starting = null;
  stateListeners.clear();
  chromaListeners.clear();
  latestChroma = null;
}
