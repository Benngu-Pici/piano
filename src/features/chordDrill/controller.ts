import {
  createChordCapture,
  midiBus,
  subscribeMicChroma,
  type CapturedChord,
  type ChordCapture,
  type NoteBus,
} from '@/io';
import { progressions, type Progression } from '@/content';
import { chordPitchClasses, matchesTarget } from '@/engine';
import { getSettings, type InputSource } from '@/store/settings';
import { createChromaHold, type ChromaFrameLike } from '../shared/chromaHold';
import { createMasteryTracker, dbMasteryStore, type MasteryStore } from '../shared/mastery';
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
  DrillGradingMode,
  ChordDrillHistoryItem,
  ChordDrillOptions,
  ChordDrillPrompt,
  ChordDrillState,
} from './contract';
import {
  comboItem,
  drillCombos,
  type DrillCombo,
  effectiveDrillConfig,
  nextPrompt,
} from './generator';
import { failedFeedback, gradeChord, IDLE_FEEDBACK, isGradable } from './grading';
import {
  addVoiceLeading,
  advanceChain,
  chainChordOk,
  chainPrompt,
  EMPTY_SEQUENCE_STATS,
  gradeChainChord,
  initialChainState,
  isValidSequenceConfig,
  markWrongTry,
  nextSequenceQuestion,
  summarizeSequence,
  type SequenceQuestion,
  type SequenceStatsAcc,
} from './sequence';
import type { SequenceVoiceLeading } from './contract';
import {
  defaultTouchMonitor,
  startTouchSession,
  touchSummary,
  type CreateTouchMonitor,
  type TouchSession,
} from '../shared/touch';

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
  /** Input source (default settings.inputSource, read at creation and at start). (T-106) */
  getInputSource?: () => InputSource;
  /** Mic chroma frames (default io `subscribeMicChroma`). */
  subscribeChroma?: (listener: (f: ChromaFrameLike) => void) => () => void;
  /** matchChroma threshold (default settings.micChordThreshold, read at start). */
  getMicChordThreshold?: () => number;
  /** Hold time above the threshold (default 250 ms). */
  micHoldMs?: number;
  /** Leitner mastery storage. `null` disables it. Default: Dexie when `persistence` is not
   *  injected, else null (tests with a fake persistence do not touch IndexedDB). (T-103) */
  mastery?: MasteryStore | null;
  /** Progression library for sequence mode (default content `progressions`). (T-125) */
  library?: readonly Progression[];
  /** Touch-quality monitor factory (default io createTouchQualityMonitor). (T-126) */
  createTouchMonitor?: CreateTouchMonitor;
}

/** Chains need at least this many distinct pitch classes to be graded (triads and up). */
const MIN_CHAIN_PITCH_CLASSES = 3;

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
  /** Switches the input source (the hook forwards settings changes); re-attaches input. */
  setInputSource(source: InputSource): void;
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
    ...(c.checkpointWeek !== undefined && { checkpointWeek: c.checkpointWeek }),
    timeLimitMs: c.timeLimitMs ?? null,
    adaptive: c.adaptive ?? false,
    ...(c.minorRoots !== undefined && { minorRoots: [...c.minorRoots] }),
    ...(c.sequence !== undefined && {
      sequence: {
        length: c.sequence.length,
        progressions: c.sequence.progressions ? [...c.sequence.progressions] : null,
      },
    }),
    ...(c.touchQuality !== undefined && { touchQuality: c.touchQuality }),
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
  const getInputSource = deps.getInputSource ?? (() => getSettings().inputSource);
  const subscribeChroma = deps.subscribeChroma ?? subscribeMicChroma;
  const getMicThreshold = deps.getMicChordThreshold ?? (() => getSettings().micChordThreshold);
  const mastery = createMasteryTracker(
    ['chord'],
    // default follows persistence: Dexie only when persistence is the default Dexie one
    deps.mastery !== undefined
      ? deps.mastery
      : deps.persistence === undefined
        ? dbMasteryStore
        : null,
  );
  const library = deps.library ?? progressions;
  const createTouchMonitor = deps.createTouchMonitor ?? defaultTouchMonitor;
  const isInvalid = (c: ChordDrillConfig) =>
    c.sequence !== undefined ? !isValidSequenceConfig(c, library) : drillCombos(c).length === 0;
  const modeOf = (src: InputSource): DrillGradingMode => (src === 'mic' ? 'chroma' : 'notes');
  const initialSource = getInputSource();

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
    invalidConfig: isInvalid(initialConfig),
    storageError: false,
    config: initialConfig,
    inputSource: initialSource,
    gradingMode: modeOf(initialSource),
    inversionCheck: modeOf(initialSource) === 'notes',
    sequence: null,
    sequenceStats: null,
    touch: null,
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
  /* sequence mode (T-125) */
  let chain: SequenceQuestion | null = null;
  /** Notes of the previous correct chord of the chain (voice-leading reference). */
  let chainPrevPlayed: number[] | null = null;
  /** Graded tries on the chord expected now (per-chord try index). */
  let chordTries = 0;
  let chainShownAt = 0;
  let seqAcc: SequenceStatsAcc = EMPTY_SEQUENCE_STATS;
  /* touch quality (T-126) */
  let touchSession: TouchSession | null = null;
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

  /** Mic mode: chroma frames → correct once the target is held above the threshold. */
  const attachChroma = () => {
    const hold = createChromaHold({ threshold: getMicThreshold(), holdMs: deps.micHoldMs });
    let pcsFor: string | null = null;
    let pcs: number[] = [];
    unsubscribe = subscribeChroma((f) => {
      const p = state.prompt;
      if (!p || resolved || state.status !== 'running') return;
      if (pcsFor !== p.id) {
        pcsFor = p.id;
        pcs = chordPitchClasses(p.symbol);
        hold.reset();
      }
      const reachedAt = hold.feed(f, pcs);
      if (reachedAt !== null) gradeChroma(Math.max(0, reachedAt - shownAt));
    });
  };

  const attachInput = () => {
    detachInput();
    if (state.gradingMode === 'chroma') {
      attachChroma();
      return;
    }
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
      const ok = state.sequence
        ? chainChordOk(notes, p.symbol)
        : matchesTarget(notes, { symbol: p.symbol, inversion: p.inversion }).ok;
      if (ok) c.flush();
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

  /** Leitner update for the prompt's first try (T-103): once per prompt, fire-and-forget. */
  let masteryDone = false;
  const recordMastery = (prompt: ChordDrillPrompt, ok: boolean) => {
    if (masteryDone || state.sequence) return;
    masteryDone = true;
    mastery.record(comboItem(prompt), ok, wallNow());
  };

  /** Picks the next prompt (effective config for the grading mode, adaptive when configured). */
  const makePrompt = (prev: ChordDrillPrompt | null) => {
    const config = effectiveDrillConfig(state.config, state.gradingMode);
    const avoid = prev ? comboItem(prev) : null;
    const pick =
      state.config.adaptive === true
        ? (pool: readonly DrillCombo[]) => {
            const byItem = new Map(pool.map((c) => [comboItem(c), c]));
            const item = mastery.pick([...byItem.keys()], wallNow(), rng, avoid);
            return item === null ? null : (byItem.get(item) ?? null);
          }
        : undefined;
    return nextPrompt(config, rng, prev, makeId, pick);
  };

  /** Finishes the current prompt in the score (per question). */
  const scorePrompt = (outcome: AttemptOutcome) => {
    acc = applyOutcome(acc, outcome);
  };

  /** Outcome of a prompt that ends without a correct try (skip / timeout / stop). */
  const unansweredOutcome = (kind: 'wrong' | 'skipped'): AttemptOutcome =>
    // tries were already counted by applyWrongTry; a skip after a wrong try is a wrong prompt
    promptWrongTries > 0 ? { kind: 'wrong', tries: 0 } : { kind, tries: 0 };

  /** Stores one try / skip / timeout as an attempt row and prepends it to the history. */
  const record = (
    prompt: ChordDrillPrompt,
    feedback: ChordDrillFeedback,
    voiceLeading: SequenceVoiceLeading | null = null,
  ) => {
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
    const seq = state.sequence;
    const sequenceDetail: JsonObject | null = seq
      ? {
          chainId: seq.id,
          index: seq.current,
          length: seq.steps.length,
          progressionId: seq.progressionId,
          key: seq.keyDisplay,
          mode: seq.mode,
          voiceLeading: voiceLeading
            ? {
                verdict: voiceLeading.verdict,
                kept: voiceLeading.keptCommonTones,
                possible: voiceLeading.possibleCommonTones,
                extraMovement: voiceLeading.extraMovement,
                cost: voiceLeading.cost,
                optimalCost: voiceLeading.optimalCost,
              }
            : null,
        }
      : null;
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
          ...(sequenceDetail && { sequence: sequenceDetail }),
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
      recordMastery(p, false);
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
    masteryDone = false;
    promptTries = 0;
    promptWrongTries = 0;
    shownAt = now();
    chain = null;
    set({ prompt, feedback: IDLE_FEEDBACK, hintShown: false, sequence: null });
    armTimeLimit();
  };

  /** Shows a new chain (sequence mode): first chord current, time limit per chain. */
  const showChain = (q: SequenceQuestion) => {
    chain = q;
    chainPrevPlayed = null;
    resolved = false;
    promptTries = 0;
    promptWrongTries = 0;
    chordTries = 0;
    shownAt = now();
    chainShownAt = shownAt;
    const prevHint = state.sequence?.steps.at(-1)?.played ?? [];
    const sequence = initialChainState(q, state.gradingMode === 'notes', prevHint);
    set({
      sequence,
      prompt: chainPrompt(q, 0, sequence.hint),
      feedback: IDLE_FEEDBACK,
      hintShown: false,
    });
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
    if (state.config.sequence) {
      const q = nextSequenceQuestion(state.config, rng, chain, makeId, library);
      if (!q) {
        set({ invalidConfig: true });
        finish();
        return;
      }
      showChain(q);
      return;
    }
    const p = makePrompt(state.prompt);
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
    const touch = touchSession?.stop() ?? null;
    touchSession = null;
    if (sid) {
      const stats = summarize(acc);
      const endedAt = wallNow();
      const summary: JsonObject = {
        ...(touch && { touch: touchSummary(touch) }),
        ...(state.config.sequence && { sequence: { ...summarizeSequence(seqAcc) } }),
      };
      const hasSummary = Object.keys(summary).length > 0;
      queue.run((p) =>
        hasSummary ? p.endSession(sid, stats, endedAt, summary) : p.endSession(sid, stats, endedAt),
      );
    }
    set({
      status: summarize(acc).total === 0 ? 'idle' : 'finished',
      ...(touch && { touch }),
    });
  };

  /** A chord of the chain was right (notes or mic): next chord, or the chain is complete. */
  const chainCorrect = (
    feedbackIn: ChordDrillFeedback,
    played: readonly number[],
    voiceLeading: SequenceVoiceLeading | null,
  ) => {
    const p = state.prompt;
    const s = state.sequence;
    const q = chain;
    if (!p || !s || !q) return;
    const tryIndex = chordTries++;
    const step = s.steps[s.current];
    const feedback: ChordDrillFeedback = {
      ...feedbackIn,
      tryIndex,
      wrongTries: step?.wrongTries ?? 0,
      scoredCorrect: false,
    };
    const history = record(p, feedback, voiceLeading);
    if (voiceLeading) seqAcc = addVoiceLeading(seqAcc, voiceLeading);
    const sequenceStats = summarizeSequence(seqAcc);
    const sequence = advanceChain(s, played, voiceLeading);
    if (played.length > 0) chainPrevPlayed = [...played];
    if (!sequence.complete) {
      acc = { ...acc, tries: acc.tries + 1 };
      chordTries = 0;
      shownAt = now();
      set({
        sequence,
        sequenceStats,
        prompt: chainPrompt(q, sequence.current, sequence.hint),
        feedback,
        history,
        hintShown: false,
        score: summarize(acc),
      });
      return;
    }
    resolved = true;
    if (limitTimer !== null) clearTimer(limitTimer);
    limitTimer = null;
    const firstTry = promptWrongTries === 0;
    const chainMs = Math.max(0, Math.round(now() - chainShownAt));
    scorePrompt(firstTry ? { kind: 'correct', reactionMs: chainMs } : { kind: 'wrong', tries: 1 });
    set({
      sequence,
      sequenceStats,
      feedback: { ...feedback, scoredCorrect: firstTry },
      history,
      score: summarize(acc),
      streak: acc.streak,
      progress: { ...state.progress, current: state.progress.current + 1 },
    });
    scheduleAdvance();
  };

  /** Sequence mode: grades notes as the chord expected now (T-125). */
  const gradeChainNotes = (notes: readonly number[], reactionMs: number) => {
    const p = state.prompt;
    const s = state.sequence;
    if (state.status !== 'running' || !p || !s || resolved || s.complete) return;
    if (new Set(notes.map((n) => ((n % 12) + 12) % 12)).size < MIN_CHAIN_PITCH_CLASSES) return;
    const g = gradeChainChord(
      p.symbol,
      notes,
      s.smoothnessGraded ? chainPrevPlayed : null,
      Math.round(reactionMs),
    );
    if (g.feedback.status === 'correct') {
      chainCorrect(g.feedback, g.feedback.played, g.voiceLeading);
      return;
    }
    const tryIndex = chordTries++;
    promptWrongTries++;
    const sequence = markWrongTry(s);
    const feedback: ChordDrillFeedback = {
      ...g.feedback,
      tryIndex,
      wrongTries: sequence.steps[sequence.current]?.wrongTries ?? 1,
      scoredCorrect: false,
    };
    const history = record(p, feedback);
    acc = applyWrongTry(acc);
    set({ sequence, feedback, history, score: summarize(acc), streak: acc.streak });
  };

  const gradeNotes = (notes: readonly number[], reactionMs: number) => {
    if (state.sequence) {
      gradeChainNotes(notes, reactionMs);
      return;
    }
    const p = state.prompt;
    if (state.status !== 'running' || !p || resolved) return;
    if (!isGradable(notes)) return;
    const graded = gradeChord(p, notes, Math.round(reactionMs));
    const tryIndex = promptTries++;
    if (graded.status === 'wrong') promptWrongTries++;
    recordMastery(p, graded.status === 'correct');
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

  /** Mic mode: the target chord was held above the threshold (no notes, inversion unchecked). */
  const gradeChroma = (reactionMs: number) => {
    const p = state.prompt;
    if (state.status !== 'running' || !p || resolved) return;
    if (state.sequence) {
      if (state.sequence.complete) return;
      chainCorrect(
        { ...IDLE_FEEDBACK, status: 'correct', reason: 'ok', reactionMs: Math.round(reactionMs) },
        [],
        null,
      );
      return;
    }
    const tryIndex = promptTries++;
    recordMastery(p, true);
    const feedback: ChordDrillFeedback = {
      ...IDLE_FEEDBACK,
      status: 'correct',
      reason: 'ok',
      reactionMs: Math.round(reactionMs),
      tryIndex,
      wrongTries: promptWrongTries,
      scoredCorrect: promptWrongTries === 0,
    };
    resolved = true;
    if (limitTimer !== null) clearTimer(limitTimer);
    limitTimer = null;
    const history = record(p, feedback);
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
  };

  const setSource = (source: InputSource) => {
    const gradingMode = modeOf(source);
    set({ inputSource: source, gradingMode, inversionCheck: gradingMode === 'notes' });
  };

  /* ---------------- actions ---------------- */

  const start = () => {
    if (state.status === 'running') finish();
    clearTimers();
    const sid = makeId();
    const source = getInputSource();
    if (source !== state.inputSource) setSource(source);
    const sequenceMode = state.config.sequence !== undefined;
    if (state.config.adaptive === true && !sequenceMode) mastery.load();
    const firstChain = sequenceMode
      ? nextSequenceQuestion(state.config, rng, null, makeId, library)
      : null;
    const first = sequenceMode ? null : makePrompt(null);
    if (sequenceMode ? !firstChain : !first) {
      set({ invalidConfig: true });
      return;
    }
    chain = null;
    seqAcc = EMPTY_SEQUENCE_STATS;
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
      sequence: null,
      sequenceStats: sequenceMode ? summarizeSequence(seqAcc) : null,
      touch: null,
    });
    // T-126: touch quality only from a real MIDI keyboard
    if (state.config.touchQuality === true && state.inputSource === 'midi') {
      touchSession = startTouchSession((touch) => set({ touch }), bus, createTouchMonitor);
    }
    if (firstChain) showChain(firstChain);
    else if (first) showPrompt(first);
  };

  const skip = () => {
    const p = state.prompt;
    if (state.status !== 'running' || !p) return;
    if (!resolved) {
      resolved = true;
      recordMastery(p, false);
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
        invalidConfig: isInvalid(config),
        progress: { ...state.progress, total: config.count ?? null },
      });
    },
    setInputSource(source) {
      if (source === state.inputSource) return;
      setSource(source);
      if (state.status === 'running') attachInput();
    },
    dispose() {
      if (state.status === 'running') finish();
      clearTimers();
      detachInput();
    },
    whenIdle: () => Promise.all([queue.whenIdle(), mastery.whenIdle()]).then(() => undefined),
  };
}
