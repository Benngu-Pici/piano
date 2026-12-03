import type { SplendidGrandPiano } from 'smplr';
import { cutAppAudio, markAppAudio } from './appAudioActivity';
import { cadenceVoicings, parseTonicPc, type Mode } from './cadence';

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface PlayOptions {
  velocity?: number;
  /** Thời điểm AudioContext (giây). Mặc định: ngay. */
  time?: number;
}

export interface SequenceOptions {
  velocity?: number;
  /** Gọi khi hợp âm thứ i bắt đầu kêu (qua setTimeout, đồng bộ xấp xỉ với âm thanh). */
  onChord?: (index: number) => void;
  /** Độ dài nốt so với độ dài phách của hợp âm (0–1). Mặc định 0.95. */
  legato?: number;
}

export interface SequenceHandle {
  /** Dừng ngay (cắt âm + hủy phần chưa phát). */
  stop(): void;
  /** Resolve khi phát xong hoặc bị stop. */
  done: Promise<void>;
  /** Resolve với AudioContext time lúc bắt đầu. */
  started: Promise<number>;
}

export interface CadenceKey {
  tonic: string | number;
  mode?: Mode;
}

type Stopper = () => void;

/** Đuôi nhả phím ước lượng (giây) cộng vào khoảng "app đang phát" cho micro. */
const RELEASE_SEC = 0.3;

const SAMPLE_VOLUME = 100; // thang 0–127 của smplr; âm lượng tổng chỉnh bằng master gain

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.8;
let piano: SplendidGrandPiano | null = null;
let pianoPromise: Promise<boolean> | null = null;
let status: AudioStatus = 'idle';
const statusListeners = new Set<(s: AudioStatus) => void>();
/** Các nhóm âm thanh đang hoạt động (để stopAll). */
const activeGroups = new Set<{ stop: Stopper }>();

function setStatus(s: AudioStatus) {
  status = s;
  for (const l of [...statusListeners]) l(s);
}

export function getAudioStatus(): AudioStatus {
  return status;
}

export function onAudioStatus(listener: (s: AudioStatus) => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/** Lấy (hoặc tạo) AudioContext mà không await. Có thể đang ở trạng thái suspended. */
export function getAudioContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Node âm lượng tổng (metronome cũng nối vào đây). */
export function getMasterOutput(): AudioNode {
  getAudioContext();
  return master as GainNode;
}

/**
 * Gọi sau một thao tác người dùng (click/phím): tạo + resume AudioContext và bắt đầu tải
 * sample piano (không chờ). Âm thanh phát bằng oscillator cho tới khi sample tải xong.
 */
export async function ensureAudio(): Promise<AudioContext> {
  const c = getAudioContext();
  if (c.state === 'suspended') {
    try {
      await c.resume();
    } catch {
      /* trình duyệt chặn: sẽ thử lại ở gesture sau */
    }
  }
  void loadPiano();
  return c;
}

/** Tải sample SplendidGrandPiano (lazy import smplr). true nếu sẵn sàng, false nếu lỗi/offline. */
export function loadPiano(): Promise<boolean> {
  if (pianoPromise) return pianoPromise;
  const c = getAudioContext();
  setStatus('loading');
  pianoPromise = import('smplr')
    .then(async ({ SplendidGrandPiano }) => {
      const p = SplendidGrandPiano(c, { destination: getMasterOutput(), volume: SAMPLE_VOLUME });
      await p.ready;
      piano = p;
      setStatus('ready');
      return true;
    })
    .catch((err: unknown) => {
      console.warn('[audio] không tải được sample piano, dùng oscillator', err);
      pianoPromise = null; // cho phép thử lại khi có mạng
      setStatus('fallback');
      return false;
    });
  return pianoPromise;
}

function midiToHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** Âm dự phòng: triangle + sine bội, đường bao kiểu piano. */
function oscVoice(note: number, velocity: number, time: number, duration: number): Stopper {
  const c = getAudioContext();
  const out = getMasterOutput();
  const peak = 0.18 * Math.max(0.05, Math.min(1, velocity / 127));
  const g = c.createGain();
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(peak, time + 0.008);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, time + Math.min(0.6, duration));
  g.gain.setValueAtTime(peak * 0.35, time + duration);
  g.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.25);
  g.connect(out);
  const o1 = c.createOscillator();
  o1.type = 'triangle';
  o1.frequency.value = midiToHz(note);
  const o2 = c.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = midiToHz(note) * 2;
  const g2 = c.createGain();
  g2.gain.value = 0.25;
  o1.connect(g);
  o2.connect(g2).connect(g);
  const end = time + duration + 0.3;
  o1.start(time);
  o2.start(time);
  o1.stop(end);
  o2.stop(end);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = c.currentTime;
    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(0, now);
      o1.stop(now + 0.01);
      o2.stop(now + 0.01);
    } catch {
      /* đã dừng */
    }
  };
}

function voice(note: number, velocity: number, time: number, duration: number): Stopper {
  if (piano) {
    const h = piano.start({ note, velocity, time, duration });
    return () => h.stop();
  }
  return oscVoice(note, velocity, time, duration);
}

/** Đổi AudioContext time (giây) sang performance.now() (ms), tính cả độ trễ ra loa. */
function ctxTimeToPerfMs(c: AudioContext, t: number): number {
  const outLatency = Number(c.outputLatency) || 0;
  return performance.now() + (t - c.currentTime + outLatency) * 1000;
}

/** Báo cho micro biết app đang phát trong [startTime, endTime] (AudioContext time). */
function markBusy(startTime: number, endTime: number) {
  const c = getAudioContext();
  markAppAudio(ctxTimeToPerfMs(c, startTime), ctxTimeToPerfMs(c, endTime + RELEASE_SEC));
}

function track(stoppers: Stopper[], endTime: number, startTime?: number): { stop: Stopper } {
  const c = getAudioContext();
  markBusy(startTime ?? c.currentTime, endTime);
  const group = {
    stop: () => {
      for (const s of stoppers) s();
      activeGroups.delete(group);
    },
  };
  activeGroups.add(group);
  const ms = Math.max(0, (endTime - c.currentTime) * 1000) + 500;
  setTimeout(() => activeGroups.delete(group), ms);
  return group;
}

/** Phát 1 nốt. Trả về hàm dừng. */
export function playNote(note: number, durationSec = 1, opts: PlayOptions = {}): Stopper {
  return playChord([note], durationSec, opts);
}

/** Phát nhiều nốt cùng lúc. Trả về hàm dừng. */
export function playChord(notes: number[], durationSec = 1.5, opts: PlayOptions = {}): Stopper {
  const c = getAudioContext();
  if (c.state === 'suspended') void c.resume();
  if (!pianoPromise) void loadPiano();
  const time = opts.time ?? c.currentTime + 0.01;
  const vel = opts.velocity ?? 80;
  const stoppers = notes.map((n) => voice(n, vel, time, durationSec));
  return track(stoppers, time + durationSec, time).stop;
}

/**
 * Phát chuỗi hợp âm theo tempo. Lên lịch toàn bộ theo AudioContext.currentTime.
 * @param beatsPerChord số phách mỗi hợp âm (mặc định 1)
 */
export function playSequence(
  chords: number[][],
  bpm: number,
  beatsPerChord = 1,
  opts: SequenceOptions = {},
): SequenceHandle {
  let cancelled = false;
  let stopGroup: Stopper | null = null;
  const timers: ReturnType<typeof setTimeout>[] = [];
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((r) => (resolveDone = r));
  let resolveStarted: (t: number) => void = () => {};
  const started = new Promise<number>((r) => (resolveStarted = r));

  const stop = () => {
    cancelled = true;
    stopGroup?.();
    for (const t of timers) clearTimeout(t);
    resolveDone();
  };

  void ensureAudio().then((c) => {
    if (cancelled) return;
    const chordSec = (60 / Math.max(1, bpm)) * beatsPerChord;
    const legato = opts.legato ?? 0.95;
    const vel = opts.velocity ?? 80;
    const start = c.currentTime + 0.06;
    const stoppers: Stopper[] = [];
    chords.forEach((chord, i) => {
      const t = start + i * chordSec;
      for (const n of chord) stoppers.push(voice(n, vel, t, chordSec * legato));
      if (opts.onChord) {
        const cb = opts.onChord;
        timers.push(setTimeout(() => cb(i), Math.max(0, (t - c.currentTime) * 1000)));
      }
    });
    const end = start + chords.length * chordSec;
    stopGroup = track(stoppers, end, start).stop;
    resolveStarted(start);
    timers.push(setTimeout(resolveDone, Math.max(0, (end - c.currentTime) * 1000)));
  });

  const handle = { stop, done, started };
  activeSequences.add(handle);
  void done.then(() => activeSequences.delete(handle));
  return handle;
}

const activeSequences = new Set<SequenceHandle>();

/**
 * Phát I–IV–V–I (thứ: i–iv–V–i) định tone.
 * @param key pitch class 0–11 (0 = C) hoặc { tonic: 'Eb' | 3, mode }
 */
export function playCadence(
  key: number | CadenceKey,
  mode: Mode = 'major',
  opts: SequenceOptions & { bpm?: number; beatsPerChord?: number } = {},
): SequenceHandle {
  let pc: number;
  let m = mode;
  if (typeof key === 'number') pc = key;
  else {
    m = key.mode ?? mode;
    const parsed = typeof key.tonic === 'number' ? key.tonic : parseTonicPc(key.tonic);
    if (parsed === null) throw new Error(`Tonic không hợp lệ: ${String(key.tonic)}`);
    pc = parsed;
  }
  return playSequence(cadenceVoicings(pc, m), opts.bpm ?? 90, opts.beatsPerChord ?? 2, opts);
}

/** Dừng mọi âm thanh (nốt, hợp âm, chuỗi). Không dừng metronome. */
export function stopAll(): void {
  for (const s of [...activeSequences]) s.stop();
  for (const g of [...activeGroups]) g.stop();
  piano?.stop();
  cutAppAudio();
}

/** Âm lượng tổng 0..1 (áp cho piano, oscillator dự phòng và metronome). */
export function setVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
}

export function getVolume(): number {
  return volume;
}

/** Chỉ dùng trong test: thay AudioContext giả. */
export function _setAudioContextForTests(c: AudioContext | null) {
  ctx = c;
  master = null;
  piano = null;
  pianoPromise = null;
  status = 'idle';
  if (c) {
    master = c.createGain();
    master.gain.value = volume;
    master.connect(c.destination);
  }
}
