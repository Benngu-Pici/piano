import {
  createChordCapture,
  midiBus,
  type CapturedChord,
  type ChordCapture,
  type NoteBus,
} from '@/io';
import { matchesTarget } from '@/engine';
import { getSettings } from '@/store/settings';
import type { JsonObject } from '@/db/db';
import {
  createId,
  createPersistenceQueue,
  dbPersistence,
  type FeaturePersistence,
} from '../shared/persistence';
import {
  applyOutcome,
  applyWrongTry,
  EMPTY_SCORE,
  summarize,
  type AttemptOutcome,
  type ScoreAccumulator,
} from '../shared/score';
import type {
  ChordDrillConfig,
  ChordDrillFeedback,
  ChordDrillHistoryItem,
  ChordDrillOptions,
  ChordDrillPrompt,
  ChordDrillState,
} from './contract';
import { drillCombos, nextPrompt } from './generator';
import { failedFeedback, gradeChord, IDLE_FEEDBACK, isGradable } from './grading';

/** Injectable dependencies (defaults = real app singletons). */
export interface ChordDrillDeps extends ChordDrillOptions {
  /** Note source (default the shared midiBus). */
  bus?: NoteBus;
  /** Monotonic clock in ms, same base as NoteEvent.time (default performance.now). */
  now?: () => number;
  /** Wall clock for stored rows (default Date.now). */
  wallNow?: () => number;
  rng?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Capture window (default settings.captureWindowMs, read at start). */
  getWindowMs?: () => number;
  /** Storage (default Dexie). `null` disables persistence. */
  persistence?: FeaturePersistence | null;
  /** Max history entries (default 20). */
  historySize?: number;
  makeId?: () => string;
}

export interface ChordDrillController {
  getState(): ChordDrillState;
  subscribe(listener: () => void): () => void;
  start(): void;
  next(): void;
  skip(): void;
  hint(): void;
  stop(): void;
  submit(notes: readonly number[]): void;
  setConfig(config: ChordDrillConfig): void;
  /** Detaches input/timers; ends a running session. The controller can be started again. */
  dispose(): void;
  /** Resolves when pending DB writes settle. */
  whenIdle(): Promise<void>;
}

export const DEFAULT_AUTO_ADVANCE_MS = 400;
const DEFAULT_HISTORY = 20;

function configToJson(c: ChordDrillConfig): JsonObject {
  return {
    keys: [...c.keys],
    qualities: [...c.qualities],
    inversions: [...c.inversions],
    count: c.count ?? null,
    timeLimitMs: c.timeLimitMs ?? null,
  };
}

/**
 * Framework-free Chord Drill engine. MIDI events are handled here (bus subscription + chord
 * capture), never through React; listeners are notified only when prompt/feedback/score change.
 */
export function createChordDrillController(
  initialConfig: ChordDrillConfig,
  deps: ChordDrillDeps = {},
): ChordDrillController {
  const bus = deps.bus ?? midiBus;
  const now = deps.now ?? (() => performance.now());
  const wallNow = deps.wallNow ?? (() => Date.now());
  const rng = deps.rng ?? Math.random;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const getWindowMs = deps.getWindowMs ?? (() => getSettings().captureWindowMs);
  const autoAdvanceMs = deps.autoAdvanceMs ?? DEFAULT_AUTO_ADVANCE_MS;
  const historySize = deps.historySize ?? DEFAULT_HISTORY;
  const makeId = deps.makeId ?? createId;

  const listeners = new Set<() => void>();
  let state: ChordDrillState = {
    status: 'idle',
    prompt: null,
    feedback: IDLE_FEEDBACK,
    score: summarize(EMPTY_SCORE),
    streak: 0,
    history: [],
    hintShown: false,
    progress: { current: 0, total: initialConfig.count ?? null },
    invalidConfig: drillCombos(initialConfig).length === 0,
    storageError: false,
    config: initialConfig,
  };

  const set = (patch: Partial<ChordDrillState>) => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };

  const queue = createPersistenceQueue(
    deps.persistence === undefined ? dbPersistence : deps.persistence,
    (err) => {
      console.warn('[chordDrill] storage error', err);
      if (!state.storageError) set({ storageError: true });
    },
  );

  let acc: ScoreAccumulator = EMPTY_SCORE;
  let sessionId: string | null = null;
  let shownAt = 0;
  /** Current prompt is done (correct/timeout); waiting for auto-advance. */
  let resolved = false;
  /** Graded tries / wrong graded tries on the current prompt (per-question scoring, T-054). */
  let promptTries = 0;
  let promptWrongTries = 0;
  let advanceTimer: unknown = null;
  let limitTimer: unknown = null;
  let capture: ChordCapture | null = null;
  let unsubscribe: (() => void) | null = null;
  /** Mirror of the capture's key/pedal state, used only for early grading. */
  const pressed = new Set<number>();
  const sustained = new Set<number>();
  let sustainOn = false;

  const clearTimers = () => {
    if (advanceTimer !== null) clearTimer(advanceTimer);
    if (limitTimer !== null) clearTimer(limitTimer);
    advanceTimer = null;
    limitTimer = null;
  };

  /* ---------------- input ---------------- */

  const onChord = (chord: CapturedChord) => {
    gradeNotes(chord.notes, Math.max(0, chord.lastAt - shownAt));
  };

  const attachInput = () => {
    detachInput();
    const c = createChordCapture({
      windowMs: getWindowMs(),
      // Default sustain mode 'bass': a pedalled LH bass below the new RH chord counts (BUG-001).
      onChord,
      now,
      setTimer,
      clearTimer,
    });
    capture = c;
    unsubscribe = bus.subscribe((e) => {
      c.handle(e);
      if (e.type === 'sustain') {
        sustainOn = e.value === true;
        if (!sustainOn) sustained.clear();
        return;
      }
      if (e.note === undefined) return;
      if (e.type === 'noteoff') {
        if (pressed.delete(e.note) && sustainOn) sustained.add(e.note);
        return;
      }
      pressed.add(e.note);
      sustained.delete(e.note);
      // Early grade: once held keys (+ a pedalled bass below them, like the capture's 'bass'
      // mode) already form the target, flush the capture instead of waiting for the window.
      const p = state.prompt;
      if (!p || resolved || state.status !== 'running' || !c.pending) return;
      if (pressed.size < 2) return;
      const notes = [...pressed];
      const lowest = Math.min(...notes);
      for (const n of sustained) if (n < lowest) notes.push(n);
      if (notes.length < 3) return;
      if (matchesTarget(notes, { symbol: p.symbol, inversion: p.inversion }).ok) c.flush();
    });
  };

  const detachInput = () => {
    unsubscribe?.();
    unsubscribe = null;
    capture?.dispose();
    capture = null;
    pressed.clear();
    sustained.clear();
    sustainOn = false;
  };

  /* ---------------- flow ---------------- */

  /** Finishes the current prompt in the score (per question). */
  const scorePrompt = (outcome: AttemptOutcome) => {
    acc = applyOutcome(acc, outcome);
  };

  /** Outcome of a prompt that ends without a correct try (skip / timeout / stop). */
  const unansweredOutcome = (kind: 'wrong' | 'skipped'): AttemptOutcome =>
    // tries were already counted by applyWrongTry; a skip after a wrong try is a wrong prompt
    promptWrongTries > 0 ? { kind: 'wrong', tries: 0 } : { kind, tries: 0 };

  /** Stores one try / skip / timeout as an attempt row and prepends it to the history. */
  const record = (prompt: ChordDrillPrompt, feedback: ChordDrillFeedback) => {
    const at = wallNow();
    const item: ChordDrillHistoryItem = {
      promptId: prompt.id,
      symbol: prompt.symbol,
      display: prompt.display,
      inversion: prompt.inversion,
      ok: feedback.status === 'correct',
      reason: feedback.reason,
      reactionMs: feedback.reactionMs,
      at,
      tryIndex: feedback.tryIndex,
    };
    // index of this row among the rows of the prompt (graded tries first, then skip/timeout)
    const tryIndex = feedback.tryIndex ?? promptTries;
    const sid = sessionId;
    const hinted = state.hintShown;
    queue.run((p) =>
      p.recordAttempt({
        feature: 'chordDrill',
        sessionId: sid,
        at,
        prompt: {
          symbol: prompt.symbol,
          root: prompt.root,
          quality: prompt.quality,
          inversion: prompt.inversion,
        },
        ok: item.ok,
        reactionMs: feedback.reactionMs,
        detail: {
          reason: feedback.reason,
          played: feedback.played,
          missing: feedback.missing,
          extra: feedback.extra,
          hinted,
          promptId: prompt.id,
          tryIndex,
          firstTry: tryIndex === 0,
        },
      }),
    );
    return [item, ...state.history].slice(0, historySize);
  };

  const armTimeLimit = () => {
    const limit = state.config.timeLimitMs;
    if (limit === undefined || limit <= 0) return;
    limitTimer = setTimer(() => {
      limitTimer = null;
      const p = state.prompt;
      if (!p || resolved || state.status !== 'running') return;
      resolved = true;
      const feedback = { ...failedFeedback('timeout'), wrongTries: promptWrongTries };
      const history = record(p, feedback);
      scorePrompt(unansweredOutcome('wrong'));
      set({
        feedback,
        history,
        score: summarize(acc),
        streak: acc.streak,
        progress: { ...state.progress, current: state.progress.current + 1 },
      });
      scheduleAdvance();
    }, limit);
  };

  const scheduleAdvance = () => {
    if (advanceTimer !== null) clearTimer(advanceTimer);
    advanceTimer = setTimer(() => {
      advanceTimer = null;
      advance();
    }, autoAdvanceMs);
  };

  const showPrompt = (prompt: ChordDrillPrompt) => {
    resolved = false;
    promptTries = 0;
    promptWrongTries = 0;
    shownAt = now();
    set({ prompt, feedback: IDLE_FEEDBACK, hintShown: false });
    armTimeLimit();
  };

  const advance = () => {
    clearTimers();
    if (state.status !== 'running') return;
    const total = state.config.count;
    if (total !== undefined && state.progress.current >= total) {
      finish();
      return;
    }
    const p = nextPrompt(state.config, rng, state.prompt, makeId);
    if (!p) {
      set({ invalidConfig: true });
      finish();
      return;
    }
    showPrompt(p);
  };

  const finish = () => {
    clearTimers();
    detachInput();
    // Stopped on a prompt already failed by a wrong try → that question counts as wrong.
    if (state.prompt && !resolved && promptWrongTries > 0) {
      resolved = true;
      scorePrompt(unansweredOutcome('wrong'));
      set({
        score: summarize(acc),
        streak: acc.streak,
        progress: { ...state.progress, current: state.progress.current + 1 },
      });
    }
    const sid = sessionId;
    sessionId = null;
    if (sid) {
      const stats = summarize(acc);
      const endedAt = wallNow();
      queue.run((p) => p.endSession(sid, stats, endedAt));
    }
    set({ status: summarize(acc).total === 0 ? 'idle' : 'finished' });
  };

  const gradeNotes = (notes: readonly number[], reactionMs: number) => {
    const p = state.prompt;
    if (state.status !== 'running' || !p || resolved) return;
    if (!isGradable(notes)) return;
    const graded = gradeChord(p, notes, Math.round(reactionMs));
    const tryIndex = promptTries++;
    if (graded.status === 'wrong') promptWrongTries++;
    const feedback: ChordDrillFeedback = {
      ...graded,
      tryIndex,
      wrongTries: promptWrongTries,
      scoredCorrect: graded.status === 'correct' && promptWrongTries === 0,
    };
    if (feedback.status === 'correct') {
      resolved = true;
      if (limitTimer !== null) clearTimer(limitTimer);
      limitTimer = null;
      const history = record(p, feedback);
      // first-try correct → correct (+ reaction time); correct retry → the prompt is wrong
      scorePrompt(
        feedback.scoredCorrect
          ? { kind: 'correct', reactionMs: feedback.reactionMs }
          : { kind: 'wrong', tries: 1 },
      );
      set({
        feedback,
        history,
        score: summarize(acc),
        streak: acc.streak,
        progress: { ...state.progress, current: state.progress.current + 1 },
      });
      scheduleAdvance();
    } else {
      const history = record(p, feedback);
      acc = applyWrongTry(acc);
      set({ feedback, history, score: summarize(acc), streak: acc.streak });
    }
  };

  /* ---------------- actions ---------------- */

  const start = () => {
    if (state.status === 'running') finish();
    clearTimers();
    const sid = makeId();
    const first = nextPrompt(state.config, rng, null, makeId);
    if (!first) {
      set({ invalidConfig: true });
      return;
    }
    acc = EMPTY_SCORE;
    sessionId = sid;
    const startedAt = wallNow();
    const config = configToJson(state.config);
    queue.run((p) => p.startSession({ id: sid, feature: 'chordDrill', config, startedAt }));
    attachInput();
    set({
      status: 'running',
      score: summarize(acc),
      streak: 0,
      history: [],
      invalidConfig: false,
      progress: { current: 0, total: state.config.count ?? null },
    });
    showPrompt(first);
  };

  const skip = () => {
    const p = state.prompt;
    if (state.status !== 'running' || !p) return;
    if (!resolved) {
      resolved = true;
      const feedback = { ...failedFeedback('skipped'), wrongTries: promptWrongTries };
      const history = record(p, feedback);
      scorePrompt(unansweredOutcome('skipped'));
      set({
        feedback,
        history,
        score: summarize(acc),
        streak: acc.streak,
        progress: { ...state.progress, current: state.progress.current + 1 },
      });
    }
    advance();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    next() {
      if (state.status !== 'running') start();
      else skip();
    },
    skip,
    hint() {
      if (state.status === 'running' && state.prompt && !state.hintShown) set({ hintShown: true });
    },
    stop() {
      if (state.status === 'running') finish();
    },
    submit(notes) {
      gradeNotes(notes, now() - shownAt);
    },
    setConfig(config) {
      set({
        config,
        invalidConfig: drillCombos(config).length === 0,
        progress: { ...state.progress, total: config.count ?? null },
      });
    },
    dispose() {
      if (state.status === 'running') finish();
      clearTimers();
      detachInput();
    },
    whenIdle: () => queue.whenIdle(),
  };
}
