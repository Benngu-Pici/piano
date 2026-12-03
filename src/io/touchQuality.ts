// Phân tích "chất lượng tiếng đàn" cho người tự đệm hát — CHỈ nguồn MIDI (cần velocity + CC64 thật).
// 1) Cân bằng hai tay: tay trái có đánh nặng hơn tay phải không; quãng trầm có bị "đục" không.
// 2) Pedal: khi đổi hợp âm, pedal có được nhả/đạp lại (legato pedal) hay giữ nguyên gây nhòe.
//
// Lõi thuần `createTouchAnalyzer` / `analyzeTouchEvents` (không bus, không timer) để test với
// timestamp giả; `createTouchQualityMonitor` chỉ là lớp vỏ gắn vào NoteBus.
import { midiBus, type NoteBus } from './bus';
import type { NoteEvent, Unsubscribe } from './types';

export interface TouchAnalysisOptions {
  /** Nốt < splitMidi là tay trái (khi cụm không có khoảng trống > handGapSemitones). Mặc định 60 (C4). */
  splitMidi?: number;
  /** Cửa sổ gom onset thành một cụm hợp âm (ms). Mặc định 60. */
  clusterMs?: number;
  /** Trong một cụm, khoảng cách giữa 2 nốt liền > giá trị này (nửa cung) → tách tay tại đó. Mặc định 12. */
  handGapSemitones?: number;
  /** Số nốt gần nhất mỗi tay dùng cho trung bình velocity. Mặc định 20. */
  velocityWindow?: number;
  /** lhTooHeavy khi avgLH > avgRH + margin. Mặc định 12. */
  lhHeavyMargin?: number;
  /** …và avgLH > ngưỡng tuyệt đối này. Mặc định 85. */
  lhHeavyMin?: number;
  /** …và cửa sổ LH có ít nhất bấy nhiêu nốt. Mặc định 8. */
  lhHeavyMinNotes?: number;
  /** …và cửa sổ RH có ít nhất bấy nhiêu nốt (để so sánh có nghĩa). Mặc định 3. */
  rhMinNotes?: number;
  /** Ngưỡng "quãng trầm": nốt LH < giá trị này. Mặc định 52 (E3). */
  muddyBelowMidi?: number;
  /** Số nốt LH dưới ngưỡng tối thiểu để coi là hợp âm trầm. Mặc định 3. */
  muddyMinNotes?: number;
  /** Cụm cần ít nhất bấy nhiêu nốt mới xét "đổi hợp âm". Mặc định 2 (bỏ qua nốt giai điệu đơn). */
  minChordNotes?: number;
  /** Đổi hợp âm khi hiệu đối xứng tập pitch class ≥ giá trị này. Mặc định 2. */
  minPcDiff?: number;
  /** Cửa sổ pedal quanh onset hợp âm mới: bắt đầu (ms, âm = trước onset). Mặc định -80. */
  pedalWindowBeforeMs?: number;
  /** …kết thúc (ms sau onset). Mặc định 250. */
  pedalWindowAfterMs?: number;
  /** Số sự kiện gần nhất giữ lại trong danh sách. Mặc định 5. */
  recentLimit?: number;
  /** Chỉ phân tích event từ các nguồn này. Mặc định ['midi']. */
  sources?: readonly NoteEvent['source'][];
}

export type PedalChangeKind = 'clean' | 'blurred' | 'noPedal';

export interface PedalChangeEvent {
  /** Thời điểm onset hợp âm mới (ms, cùng gốc với NoteEvent.time). */
  time: number;
  kind: PedalChangeKind;
  /** Với 'clean': thời điểm nhả pedal so với onset (ms, có thể âm). */
  releaseOffsetMs?: number;
  /** Với 'clean': thời điểm đạp lại so với onset (ms) nếu đã thấy trong cửa sổ. */
  repedalOffsetMs?: number;
}

export interface MuddyEvent {
  time: number;
  /** Các nốt LH dưới ngưỡng, tăng dần. */
  notes: number[];
}

export interface TouchSnapshot {
  /** Số nốt (noteon MIDI) đã phân tích. */
  notes: number;
  hands: {
    avgLH: number | null;
    avgRH: number | null;
    /** avgLH - avgRH (null nếu thiếu một tay). Dương = tay trái nặng hơn. */
    balance: number | null;
    /** Số nốt hiện có trong cửa sổ trung bình mỗi tay. */
    lhCount: number;
    rhCount: number;
    lhTooHeavy: boolean;
  };
  muddyLowVoicing: number;
  recentMuddy: MuddyEvent[];
  pedal: {
    changes: number;
    cleanChanges: number;
    blurredChanges: number;
    noPedalChanges: number;
    /** clean / (clean + blurred) — chỉ tính các lần đổi hợp âm có dùng pedal; null nếu chưa có. */
    cleanRatio: number | null;
    /** Tối đa `recentLimit` sự kiện gần nhất, cũ → mới. */
    recent: PedalChangeEvent[];
  };
}

export interface TouchAnalyzer {
  /** Đưa một event vào (theo thứ tự thời gian). */
  push(e: NoteEvent): void;
  /** Báo thời gian hiện tại: đóng cụm đã hết cửa sổ, chốt các lần đổi hợp âm đã hết cửa sổ pedal. */
  advance(now: number): void;
  /** Chốt mọi thứ đang chờ (cuối chuỗi event). */
  finalize(): void;
  /** Còn cụm mở hoặc lần đổi hợp âm đang chờ đánh giá pedal. */
  hasPending(): boolean;
  snapshot(): TouchSnapshot;
  reset(): void;
}

const DEFAULTS = {
  splitMidi: 60,
  clusterMs: 60,
  handGapSemitones: 12,
  velocityWindow: 20,
  lhHeavyMargin: 12,
  lhHeavyMin: 85,
  lhHeavyMinNotes: 8,
  rhMinNotes: 3,
  muddyBelowMidi: 52,
  muddyMinNotes: 3,
  minChordNotes: 2,
  minPcDiff: 2,
  pedalWindowBeforeMs: -80,
  pedalWindowAfterMs: 250,
  recentLimit: 5,
  sources: ['midi'] as readonly NoteEvent['source'][],
} satisfies Required<TouchAnalysisOptions>;

export const TOUCH_QUALITY_DEFAULTS: Readonly<Required<TouchAnalysisOptions>> = DEFAULTS;

interface ClusterNote {
  note: number;
  velocity: number;
}

interface Cluster {
  start: number;
  notes: ClusterNote[];
}

interface PedalTransition {
  time: number;
  down: boolean;
}

/** Chia một cụm (đã sắp tăng dần) thành [LH, RH]. */
export function splitHands(
  sortedNotes: readonly number[],
  splitMidi = DEFAULTS.splitMidi,
  gap = DEFAULTS.handGapSemitones,
): { lh: number[]; rh: number[] } {
  let bestIdx = -1;
  let bestGap = gap;
  for (let i = 1; i < sortedNotes.length; i++) {
    const d = sortedNotes[i]! - sortedNotes[i - 1]!;
    if (d > bestGap) {
      bestGap = d;
      bestIdx = i;
    }
  }
  if (bestIdx > 0) {
    return { lh: sortedNotes.slice(0, bestIdx), rh: sortedNotes.slice(bestIdx) };
  }
  return {
    lh: sortedNotes.filter((n) => n < splitMidi),
    rh: sortedNotes.filter((n) => n >= splitMidi),
  };
}

function pcSet(notes: readonly number[]): Set<number> {
  return new Set(notes.map((n) => ((n % 12) + 12) % 12));
}

function symDiff(a: Set<number>, b: Set<number>): number {
  let d = 0;
  for (const x of a) if (!b.has(x)) d++;
  for (const x of b) if (!a.has(x)) d++;
  return d;
}

function mean(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

export function createTouchAnalyzer(opts: TouchAnalysisOptions = {}): TouchAnalyzer {
  const o: Required<TouchAnalysisOptions> = { ...DEFAULTS, ...opts };
  const sources = new Set(o.sources);

  let noteCount = 0;
  let lhVel: number[] = [];
  let rhVel: number[] = [];
  let muddyCount = 0;
  let recentMuddy: MuddyEvent[] = [];

  let open: Cluster | null = null;
  let prevChordPcs: Set<number> | null = null;
  let pendingChanges: number[] = []; // onset times chờ chốt pedal

  let pedalBefore = false; // trạng thái pedal trước transition cũ nhất còn giữ
  let pedalHistory: PedalTransition[] = [];
  let pedalNow = false;

  let changes = 0;
  let clean = 0;
  let blurred = 0;
  let noPedal = 0;
  let recentPedal: PedalChangeEvent[] = [];

  function pushLimited<T>(arr: T[], x: T, limit: number): T[] {
    const next = [...arr, x];
    return next.length > limit ? next.slice(next.length - limit) : next;
  }

  function addVel(arr: number[], v: number): number[] {
    arr.push(v);
    if (arr.length > o.velocityWindow) arr.splice(0, arr.length - o.velocityWindow);
    return arr;
  }

  function pedalStateBefore(t: number): boolean {
    let s = pedalBefore;
    for (const tr of pedalHistory) {
      if (tr.time >= t) break;
      s = tr.down;
    }
    return s;
  }

  function evaluateChange(onset: number): void {
    const from = onset + o.pedalWindowBeforeMs;
    const to = onset + o.pedalWindowAfterMs;
    const wasDown = pedalStateBefore(from);
    const inWin = pedalHistory.filter((tr) => tr.time >= from && tr.time <= to);
    let ev: PedalChangeEvent;
    if (wasDown) {
      const up = inWin.find((tr) => !tr.down);
      if (up) {
        const re = inWin.find((tr) => tr.down && tr.time > up.time);
        ev = { time: onset, kind: 'clean', releaseOffsetMs: up.time - onset };
        if (re) ev.repedalOffsetMs = re.time - onset;
      } else {
        ev = { time: onset, kind: 'blurred' };
      }
    } else {
      const firstDown = inWin.find((tr) => tr.down);
      if (!firstDown) {
        ev = { time: onset, kind: 'noPedal' };
      } else if (firstDown.time < onset) {
        // Đạp xuống ngay trước onset: hợp âm cũ (còn giữ tay) bị kéo sang hợp âm mới,
        // trừ khi lại nhả trong cửa sổ.
        const upAfter = inWin.find((tr) => !tr.down && tr.time > firstDown.time);
        if (upAfter) {
          const re = inWin.find((tr) => tr.down && tr.time > upAfter.time);
          ev = { time: onset, kind: 'clean', releaseOffsetMs: upAfter.time - onset };
          if (re) ev.repedalOffsetMs = re.time - onset;
        } else {
          ev = { time: onset, kind: 'blurred' };
        }
      } else {
        // Pedal đã nhả từ trước, đạp lại sau onset → sạch.
        ev = { time: onset, kind: 'clean', repedalOffsetMs: firstDown.time - onset };
      }
    }
    if (ev.kind === 'clean') clean++;
    else if (ev.kind === 'blurred') blurred++;
    else noPedal++;
    recentPedal = pushLimited(recentPedal, ev, o.recentLimit);
  }

  function closeCluster(c: Cluster): void {
    const sorted = [...c.notes].sort((a, b) => a.note - b.note);
    const pitches = sorted.map((n) => n.note);
    const { lh } = splitHands(pitches, o.splitMidi, o.handGapSemitones);
    const lhCount = lh.length;
    sorted.forEach((n, i) => {
      if (i < lhCount) addVel(lhVel, n.velocity);
      else addVel(rhVel, n.velocity);
    });

    // Quãng trầm đục: ≥ muddyMinNotes nốt LH dưới ngưỡng, có quãng 3 (3–4 nửa cung) giữa 2 nốt liền.
    const low = lh.filter((n) => n < o.muddyBelowMidi);
    if (low.length >= o.muddyMinNotes) {
      let hasThird = false;
      for (let i = 1; i < low.length; i++) {
        const d = low[i]! - low[i - 1]!;
        if (d === 3 || d === 4) hasThird = true;
      }
      if (hasThird) {
        muddyCount++;
        recentMuddy = pushLimited(recentMuddy, { time: c.start, notes: low }, o.recentLimit);
      }
    }

    // Đổi hợp âm.
    const uniq = new Set(pitches);
    if (uniq.size >= o.minChordNotes) {
      const pcs = pcSet(pitches);
      if (prevChordPcs && symDiff(prevChordPcs, pcs) >= o.minPcDiff) {
        changes++;
        pendingChanges.push(c.start);
      }
      prevChordPcs = pcs;
    }
  }

  function prunePedal(now: number): void {
    let keepFrom = now - 1000;
    if (open) keepFrom = Math.min(keepFrom, open.start + o.pedalWindowBeforeMs - 1);
    for (const p of pendingChanges) keepFrom = Math.min(keepFrom, p + o.pedalWindowBeforeMs - 1);
    while (pedalHistory.length > 0 && pedalHistory[0]!.time < keepFrom) {
      pedalBefore = pedalHistory[0]!.down;
      pedalHistory.shift();
    }
  }

  function advance(now: number): void {
    if (open && now > open.start + o.clusterMs) {
      const c = open;
      open = null;
      closeCluster(c);
    }
    if (pendingChanges.length > 0) {
      const still: number[] = [];
      for (const t of pendingChanges) {
        if (now > t + o.pedalWindowAfterMs) evaluateChange(t);
        else still.push(t);
      }
      pendingChanges = still;
    }
    prunePedal(now);
  }

  function push(e: NoteEvent): void {
    if (!sources.has(e.source)) return;
    advance(e.time);
    if (e.type === 'sustain') {
      const down = e.value === true;
      if (down !== pedalNow) {
        pedalNow = down;
        pedalHistory.push({ time: e.time, down });
      }
      return;
    }
    if (e.type !== 'noteon' || e.note === undefined) return;
    const velocity = e.velocity ?? 64;
    if (velocity <= 0) return; // noteon vel 0 = noteoff
    noteCount++;
    if (!open) open = { start: e.time, notes: [] };
    open.notes.push({ note: e.note, velocity });
  }

  function finalize(): void {
    if (open) {
      const c = open;
      open = null;
      closeCluster(c);
    }
    for (const t of pendingChanges) evaluateChange(t);
    pendingChanges = [];
  }

  function snapshot(): TouchSnapshot {
    const avgLH = mean(lhVel);
    const avgRH = mean(rhVel);
    const balance = avgLH !== null && avgRH !== null ? avgLH - avgRH : null;
    const lhTooHeavy =
      avgLH !== null &&
      avgRH !== null &&
      lhVel.length >= o.lhHeavyMinNotes &&
      rhVel.length >= o.rhMinNotes &&
      avgLH > avgRH + o.lhHeavyMargin &&
      avgLH > o.lhHeavyMin;
    const pedaled = clean + blurred;
    return {
      notes: noteCount,
      hands: {
        avgLH,
        avgRH,
        balance,
        lhCount: lhVel.length,
        rhCount: rhVel.length,
        lhTooHeavy,
      },
      muddyLowVoicing: muddyCount,
      recentMuddy: recentMuddy.map((m) => ({ time: m.time, notes: [...m.notes] })),
      pedal: {
        changes,
        cleanChanges: clean,
        blurredChanges: blurred,
        noPedalChanges: noPedal,
        cleanRatio: pedaled > 0 ? clean / pedaled : null,
        recent: recentPedal.map((p) => ({ ...p })),
      },
    };
  }

  function reset(): void {
    noteCount = 0;
    lhVel = [];
    rhVel = [];
    muddyCount = 0;
    recentMuddy = [];
    open = null;
    prevChordPcs = null;
    pendingChanges = [];
    // Giữ trạng thái pedal hiện tại (pedal vật lý vẫn có thể đang đạp).
    pedalBefore = pedalNow;
    pedalHistory = [];
    changes = 0;
    clean = 0;
    blurred = 0;
    noPedal = 0;
    recentPedal = [];
  }

  return {
    push,
    advance,
    finalize,
    hasPending: () => open !== null || pendingChanges.length > 0,
    snapshot,
    reset,
  };
}

/** Phân tích trọn một chuỗi event (đã sắp theo thời gian). Thuần — dùng cho test/replay. */
export function analyzeTouchEvents(
  events: readonly NoteEvent[],
  opts: TouchAnalysisOptions = {},
): TouchSnapshot {
  const a = createTouchAnalyzer(opts);
  for (const e of events) a.push(e);
  a.finalize();
  return a.snapshot();
}

export interface TouchQualityMonitorOptions extends TouchAnalysisOptions {
  /** Bus nguồn. Mặc định midiBus. */
  bus?: NoteBus;
  /** Đồng hồ (ms), cùng gốc với NoteEvent.time. Mặc định performance.now. */
  now?: () => number;
  /** Chu kỳ tối thiểu giữa 2 lần báo listener (ms). Mặc định 250 (~4 Hz). */
  throttleMs?: number;
}

export type TouchSnapshotListener = (s: TouchSnapshot) => void;

export interface TouchQualityMonitor {
  start(): void;
  stop(): void;
  reset(): void;
  isRunning(): boolean;
  /** Snapshot tại thời điểm hiện tại (đóng cụm/chốt pedal đã hết cửa sổ). */
  snapshot(): TouchSnapshot;
  /** Nhận snapshot tối đa ~1 lần / throttleMs khi có event mới. */
  subscribe(listener: TouchSnapshotListener): Unsubscribe;
}

/** Gắn bộ phân tích vào NoteBus (chỉ nguồn 'midi'). Không dùng React state. */
export function createTouchQualityMonitor(
  opts: TouchQualityMonitorOptions = {},
): TouchQualityMonitor {
  const { bus = midiBus, now = () => performance.now(), throttleMs = 250, ...analysisOpts } = opts;
  const analyzer = createTouchAnalyzer(analysisOpts);
  const sources = new Set(analysisOpts.sources ?? DEFAULTS.sources);
  const listeners = new Set<TouchSnapshotListener>();
  let unsub: Unsubscribe | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function snapshot(): TouchSnapshot {
    analyzer.advance(now());
    return analyzer.snapshot();
  }

  function schedule(): void {
    if (timer !== null || listeners.size === 0) return;
    timer = setTimeout(() => {
      timer = null;
      const s = snapshot();
      for (const l of [...listeners]) {
        try {
          l(s);
        } catch (err) {
          console.error('[touchQuality] listener error', err);
        }
      }
      // Còn cụm/pedal đang chờ → báo thêm một lần khi chốt xong.
      if (unsub && analyzer.hasPending()) schedule();
    }, throttleMs);
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  return {
    start() {
      if (unsub) return;
      unsub = bus.subscribe((e) => {
        if (!sources.has(e.source)) return;
        analyzer.push(e);
        schedule();
      });
    },
    stop() {
      unsub?.();
      unsub = null;
      clearTimer();
    },
    reset() {
      analyzer.reset();
    },
    isRunning: () => unsub !== null,
    snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearTimer();
      };
    },
  };
}
