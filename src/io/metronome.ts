import { getAudioContext, getMasterOutput } from './audio';
import { markAppAudio } from './appAudioActivity';

export type TickLevel = 'accent' | 'beat' | 'sub';

export interface MetronomeTick {
  /** Số thứ tự tick kể từ start (0-based). */
  index: number;
  /** Ô nhịp (0-based), phách trong ô (0-based), phân nhịp trong phách (0-based). */
  bar: number;
  beat: number;
  sub: number;
  level: TickLevel;
  /** Thời điểm AudioContext (giây) tick kêu. */
  time: number;
}

/** Cấu hình sẵn cho các nhịp hay dùng. bpm tính theo phách (6/8, 12/8: phách = nốt đen chấm). */
export const METER_PRESETS = {
  '4/4': { beatsPerBar: 4, subdivision: 1 },
  '3/4': { beatsPerBar: 3, subdivision: 1 },
  '6/8': { beatsPerBar: 2, subdivision: 3 },
  '12/8': { beatsPerBar: 4, subdivision: 3 },
} as const;
export type MeterName = keyof typeof METER_PRESETS;

/** Context tối thiểu metronome cần (cho phép giả lập trong test). */
export interface ClockContext {
  readonly currentTime: number;
}

export interface WakeTimer {
  start(fn: () => void, intervalMs: number): void;
  stop(): void;
}

export interface MetronomeOptions {
  bpm: number;
  beatsPerBar?: number;
  /** Số tick mỗi phách: 1 = chỉ phách, 2 = móc đơn, 3 = chùm ba (6/8, 12/8). */
  subdivision?: number;
  /** Nhấn phách 1 (mặc định true). */
  accentFirst?: boolean;
  /** Gọi khi tick kêu (qua setTimeout, căn theo thời gian âm thanh) — cho UI. */
  onTick?: (tick: MetronomeTick) => void;
  /** Gọi ngay lúc tick được lên lịch (trước khi kêu, có `time`) — cho logic chấm nhịp. */
  onSchedule?: (tick: MetronomeTick) => void;
  /** Mặc định: AudioContext chung từ audio.ts. */
  context?: ClockContext;
  /** Mặc định: click oscillator nối vào master output. */
  playClick?: (time: number, level: TickLevel) => void;
  /** Bộ đánh thức scheduler. Mặc định: Web Worker (không bị throttle khi đổi tab), fallback setInterval. */
  timer?: WakeTimer;
  /** Chu kỳ đánh thức (ms). Mặc định 25. */
  lookaheadMs?: number;
  /** Lên lịch trước bao xa (giây). Mặc định 0.1; khi tab ẩn tự tăng lên 1.0. */
  scheduleAheadSec?: number;
  /** Hàm hẹn giờ cho onTick (test có thể thay). */
  setTimeoutFn?: (fn: () => void, ms: number) => unknown;
}

export interface Metronome {
  start(): void;
  stop(): void;
  setBpm(bpm: number): void;
  setMeter(beatsPerBar: number, subdivision?: number): void;
  setAccentFirst(on: boolean): void;
  readonly running: boolean;
  readonly bpm: number;
}

const HIDDEN_AHEAD_SEC = 1.0;

function defaultClick(time: number, level: TickLevel) {
  const c = getAudioContext();
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.frequency.value = level === 'accent' ? 1760 : level === 'beat' ? 1320 : 880;
  const peak = level === 'accent' ? 0.5 : level === 'beat' ? 0.32 : 0.16;
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(peak, time + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(g).connect(getMasterOutput());
  osc.start(time);
  osc.stop(time + 0.06);
  // Micro không chấm tiếng click (khoảng tắt mặc định của appAudioActivity áp sau click).
  const outLatency = Number(c.outputLatency) || 0;
  const startMs = performance.now() + (time - c.currentTime + outLatency) * 1000;
  markAppAudio(startMs, startMs + 60);
}

const WORKER_SRC = `let id=null;onmessage=(e)=>{if(e.data&&e.data.cmd==='start'){clearInterval(id);id=setInterval(()=>postMessage(0),e.data.ms);}else{clearInterval(id);id=null;}};`;

/** Timer đánh thức chạy trong Web Worker: không bị trình duyệt bóp khi tab ẩn. */
export function createDefaultWakeTimer(): WakeTimer {
  let worker: Worker | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  return {
    start(fn, ms) {
      this.stop();
      try {
        if (typeof Worker === 'undefined' || typeof URL.createObjectURL !== 'function') {
          throw new Error('no worker');
        }
        const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
        worker = new Worker(url);
        URL.revokeObjectURL(url);
        worker.onmessage = () => fn();
        worker.postMessage({ cmd: 'start', ms });
      } catch {
        worker = null;
        interval = setInterval(fn, ms);
      }
    },
    stop() {
      if (worker) {
        worker.postMessage({ cmd: 'stop' });
        worker.terminate();
        worker = null;
      }
      if (interval !== null) {
        clearInterval(interval);
        interval = null;
      }
    },
  };
}

/**
 * Metronome lookahead: timer chỉ dùng để "đánh thức"; mọi tick được lên lịch chính xác
 * theo `context.currentTime`, đi trước tối đa `scheduleAheadSec`.
 */
export function createMetronome(opts: MetronomeOptions): Metronome {
  let bpm = clampBpm(opts.bpm);
  let beatsPerBar = Math.max(1, Math.round(opts.beatsPerBar ?? 4));
  let subdivision = Math.max(1, Math.round(opts.subdivision ?? 1));
  let accentFirst = opts.accentFirst ?? true;
  const lookaheadMs = opts.lookaheadMs ?? 25;
  const baseAhead = opts.scheduleAheadSec ?? 0.1;
  const timer = opts.timer ?? createDefaultWakeTimer();
  const playClick = opts.playClick ?? defaultClick;
  const later = opts.setTimeoutFn ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const getCtx = (): ClockContext => opts.context ?? getAudioContext();

  let running = false;
  let nextTime = 0;
  let index = 0;
  /** Vị trí trong ô nhịp tính bằng tick (để đổi nhịp giữa chừng vẫn đúng phách). */
  let posInBar = 0;
  let bar = 0;
  let lastTickTime: number | null = null;

  const tickSec = () => 60 / bpm / subdivision;
  const ahead = () =>
    typeof document !== 'undefined' && document.hidden
      ? Math.max(baseAhead, HIDDEN_AHEAD_SEC)
      : baseAhead;

  const scheduler = () => {
    if (!running) return;
    const ctx = getCtx();
    const horizon = ctx.currentTime + ahead();
    // Nếu bị treo quá lâu (máy ngủ), bỏ qua các tick đã lỡ thay vì phát dồn.
    if (nextTime < ctx.currentTime - 0.2) {
      const missed = Math.ceil((ctx.currentTime - nextTime) / tickSec());
      advance(missed);
    }
    while (nextTime < horizon) {
      const beat = Math.floor(posInBar / subdivision);
      const sub = posInBar % subdivision;
      const level: TickLevel =
        posInBar === 0 && accentFirst ? 'accent' : sub === 0 ? 'beat' : 'sub';
      const tick: MetronomeTick = { index, bar, beat, sub, level, time: nextTime };
      playClick(nextTime, level);
      opts.onSchedule?.(tick);
      if (opts.onTick) {
        const cb = opts.onTick;
        later(() => cb(tick), Math.max(0, (nextTime - ctx.currentTime) * 1000));
      }
      advance(1);
    }
  };

  function advance(n: number) {
    for (let i = 0; i < n; i++) {
      lastTickTime = nextTime;
      nextTime += tickSec();
      index += 1;
      posInBar += 1;
      if (posInBar >= beatsPerBar * subdivision) {
        posInBar = 0;
        bar += 1;
      }
    }
  }

  const onVisibility = () => {
    if (running) scheduler();
  };

  return {
    start() {
      if (running) return;
      const ctx = getCtx();
      if (!opts.context) {
        const ac = ctx as AudioContext;
        if (ac.state === 'suspended') void ac.resume();
      }
      running = true;
      index = 0;
      posInBar = 0;
      bar = 0;
      lastTickTime = null;
      nextTime = ctx.currentTime + 0.05;
      scheduler();
      timer.start(scheduler, lookaheadMs);
      if (typeof document !== 'undefined')
        document.addEventListener('visibilitychange', onVisibility);
    },
    stop() {
      if (!running) return;
      running = false;
      timer.stop();
      if (typeof document !== 'undefined')
        document.removeEventListener('visibilitychange', onVisibility);
    },
    setBpm(next) {
      bpm = clampBpm(next);
      // Tick kế tiếp tính lại từ tick vừa lên lịch theo tempo mới.
      if (running && lastTickTime !== null) {
        nextTime = Math.max(lastTickTime + tickSec(), getCtx().currentTime);
      }
    },
    setMeter(bpb, subdiv = subdivision) {
      beatsPerBar = Math.max(1, Math.round(bpb));
      subdivision = Math.max(1, Math.round(subdiv));
      posInBar = 0;
    },
    setAccentFirst(on) {
      accentFirst = on;
    },
    get running() {
      return running;
    },
    get bpm() {
      return bpm;
    },
  };
}

function clampBpm(b: number): number {
  return Math.min(300, Math.max(20, Number.isFinite(b) ? b : 60));
}
