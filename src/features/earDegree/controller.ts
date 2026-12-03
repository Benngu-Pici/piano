import { midiBus, type NoteBus } from '@/io';
import { keyToString, type DegreeNumber, type Key } from '@/engine';
import type { JsonObject } from '@/db/db';
import {
  createId,
  createPersistenceQueue,
  dbPersistence,
  type FeaturePersistence,
} from '../shared/persistence';
import {
  applyOutcome,
  EMPTY_SCORE,
  summarize,
  type AttemptOutcome,
  type ScoreAccumulator,
} from '../shared/score';
import { degreeItem, keyItem } from '../shared/adaptive';
import { createMasteryTracker, dbMasteryStore, type MasteryStore } from '../shared/mastery';
import { ioEarAudio, type EarAudio } from './audio';
import type {
  EarDegreeConfig,
  EarDegreeFeedback,
  EarDegreeHistoryItem,
  EarDegreeOptions,
  EarDegreePrompt,
  EarDegreeState,
} from './contract';
import {
  answerFromButton,
  answerFromMidi,
  earKey,
  isCorrectAnswer,
  isValidEarConfig,
  nextEarPrompt,
  type DegreeAnswer,
  type EarPicker,
} from './generator';

export interface EarDegreeDeps extends EarDegreeOptions {
  bus?: NoteBus;
  audio?: EarAudio;
  now?: () => number;
  wallNow?: () => number;
  rng?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** `null` disables persistence. Default Dexie. */
  persistence?: FeaturePersistence | null;
  historySize?: number;
  makeId?: () => string;
  /** Leitner mastery storage. `null` disables it. Default: Dexie when `persistence` is not
   *  injected, else null (tests with a fake persistence do not touch IndexedDB). (T-103) */
  mastery?: MasteryStore | null;
}

export interface EarDegreeController {
  getState(): EarDegreeState;
  subscribe(listener: () => void): () => void;
  start(): void;
  next(): void;
  replay(): void;
  replayCadence(): void;
  answer(degree: DegreeNumber): void;
  answerNote(midi: number): void;
  stop(): void;
  setConfig(config: EarDegreeConfig): void;
  dispose(): void;
  whenIdle(): Promise<void>;
}

/** Mastery item of a key: `key:C` for major (unchanged), `key:Am` for minor keys (T-125). */
const earKeyItem = (key: Key): string =>
  keyItem(key.mode === 'minor' ? keyToString(key) : key.tonic);

export const DEFAULT_EAR_AUTO_ADVANCE_MS = 900;
export const DEFAULT_EAR_GAP_MS = 300;

export const IDLE_EAR_FEEDBACK: Readonly<EarDegreeFeedback> = {
  status: 'idle',
  answered: null,
  answeredLabel: null,
  source: null,
  correctDegree: null,
  reactionMs: null,
  skipped: false,
};

function configToJson(c: EarDegreeConfig): JsonObject {
  return {
    keys: [...c.keys],
    mode: c.mode,
    ...(c.minorScale !== undefined && { minorScale: c.minorScale }),
    level: c.level,
    range: c.range ? { low: c.range.low, high: c.range.high } : null,
    autoNext: c.autoNext,
    degrees: c.degrees ? [...c.degrees] : null,
    changeKeyEvery: c.changeKeyEvery ?? null,
    count: c.count ?? null,
    ...(c.checkpointWeek !== undefined && { checkpointWeek: c.checkpointWeek }),
    adaptive: c.adaptive ?? false,
  };
}

/**
 * Framework-free Nghe bậc engine: cadence → target playback, answers from keys 1–7 or the first
 * MIDI note-on (any octave), scoring and persistence.
 */
export function createEarDegreeController(
  initialConfig: EarDegreeConfig,
  deps: EarDegreeDeps = {},
): EarDegreeController {
  const bus = deps.bus ?? midiBus;
  const audio = deps.audio ?? ioEarAudio;
  const now = deps.now ?? (() => performance.now());
  const wallNow = deps.wallNow ?? (() => Date.now());
  const rng = deps.rng ?? Math.random;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const autoAdvanceMs = deps.autoAdvanceMs ?? DEFAULT_EAR_AUTO_ADVANCE_MS;
  const gapMs = deps.gapMs ?? DEFAULT_EAR_GAP_MS;
  const historySize = deps.historySize ?? 20;
  const makeId = deps.makeId ?? createId;
  const mastery = createMasteryTracker(
    ['degree', 'key'],
    // default follows persistence: Dexie only when persistence is the default Dexie one
    deps.mastery !== undefined
      ? deps.mastery
      : deps.persistence === undefined
        ? dbMasteryStore
        : null,
  );

  const listeners = new Set<() => void>();
  let state: EarDegreeState = {
    status: 'idle',
    phase: 'listening',
    cadencePlaying: false,
    prompt: null,
    feedback: IDLE_EAR_FEEDBACK,
    score: summarize(EMPTY_SCORE),
    streak: 0,
    history: [],
    progress: { current: 0, total: initialConfig.count ?? null },
    invalidConfig: !isValidEarConfig(initialConfig),
    storageError: false,
    config: initialConfig,
  };
  const set = (patch: Partial<EarDegreeState>) => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };

  const queue = createPersistenceQueue(
    deps.persistence === undefined ? dbPersistence : deps.persistence,
    (err) => {
      console.warn('[earDegree] storage error', err);
      if (!state.storageError) set({ storageError: true });
    },
  );

  let acc: ScoreAccumulator = EMPTY_SCORE;
  let sessionId: string | null = null;
  let questionIndex = 0;
  /** First time the target was played for the current prompt (perf clock), null = not yet. */
  let targetAt: number | null = null;
  let replays = 0;
  /** Bumped to cancel an in-flight cadence→target sequence. */
  let playToken = 0;
  let stopCadence: (() => void) | null = null;
  let timer: unknown = null;
  let unsubscribe: (() => void) | null = null;

  /** Adaptive choosers when `config.adaptive` (T-103). */
  const picker = (): EarPicker => {
    if (state.config.adaptive !== true) return {};
    const prev = state.prompt;
    return {
      degree: (degrees) => {
        const item = mastery.pick(
          degrees.map(degreeItem),
          wallNow(),
          rng,
          prev ? degreeItem(prev.degree) : null,
        );
        return item === null ? null : (degrees.find((d) => degreeItem(d) === item) ?? null);
      },
      key: (keys) => {
        const mode = state.config.mode;
        const itemOf = (k: (typeof keys)[number]) => earKeyItem(earKey(k, mode));
        const item = mastery.pick(keys.map(itemOf), wallNow(), rng);
        return item === null ? null : (keys.find((k) => itemOf(k) === item) ?? null);
      },
    };
  };

  const clearTimerSafe = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const cancelPlayback = () => {
    playToken++;
    stopCadence?.();
    stopCadence = null;
    clearTimerSafe();
  };

  const playTarget = () => {
    const p = state.prompt;
    if (!p) return;
    audio.playTarget(p.targetMidi);
    if (targetAt === null) {
      targetAt = now();
      set({ phase: state.phase === 'answered' ? 'answered' : 'answering', cadencePlaying: false });
    } else if (state.cadencePlaying) set({ cadencePlaying: false });
  };

  /** Cadence (optional) → gap → target. Cancels any sequence in flight. */
  const playQuestion = (withCadence: boolean) => {
    const p = state.prompt;
    if (!p) return;
    cancelPlayback();
    if (!withCadence) {
      playTarget();
      return;
    }
    const token = playToken;
    const handle = audio.playCadence(p.key);
    stopCadence = handle.stop;
    set({ cadencePlaying: true });
    void handle.done.then(() => {
      if (token !== playToken || state.status !== 'running') return;
      stopCadence = null;
      timer = setTimer(() => {
        timer = null;
        if (token === playToken) playTarget();
      }, gapMs);
    });
  };

  const showQuestion = (prompt: EarDegreePrompt) => {
    targetAt = null;
    replays = 0;
    set({ prompt, feedback: IDLE_EAR_FEEDBACK, phase: 'listening' });
    playQuestion(prompt.keyChanged || questionIndex === 0);
    questionIndex++;
  };

  const record = (
    prompt: EarDegreePrompt,
    feedback: EarDegreeFeedback,
    outcome: AttemptOutcome,
  ) => {
    acc = applyOutcome(acc, outcome);
    const at = wallNow();
    const ok = feedback.status === 'correct';
    // one answer per question → it is the first try (T-103 Leitner, fire-and-forget)
    mastery.record(degreeItem(prompt.degree), ok, at);
    mastery.record(earKeyItem(prompt.key), ok, at);
    const sid = sessionId;
    const replayCount = replays;
    queue.run((p) =>
      p.recordAttempt({
        feature: 'earDegree',
        sessionId: sid,
        at,
        prompt: {
          key: keyToString(prompt.key),
          mode: prompt.mode,
          minorScale: prompt.minorScale,
          level: prompt.level,
          degree: prompt.degree,
          targetMidi: prompt.targetMidi,
        },
        ok,
        reactionMs: feedback.reactionMs,
        detail: {
          answered: feedback.answered,
          answeredLabel: feedback.answeredLabel,
          source: feedback.source,
          skipped: feedback.skipped,
          replays: replayCount,
        },
      }),
    );
    const item: EarDegreeHistoryItem = {
      promptId: prompt.id,
      keyDisplay: prompt.keyDisplay,
      degree: prompt.degree,
      answered: feedback.answered,
      ok,
      reactionMs: feedback.reactionMs,
      at,
    };
    return [item, ...state.history].slice(0, historySize);
  };

  const evaluate = (a: DegreeAnswer, source: 'keys' | 'midi') => {
    const p = state.prompt;
    if (state.status !== 'running' || !p || state.phase !== 'answering' || targetAt === null)
      return;
    const ok = isCorrectAnswer(p, a);
    const reactionMs = Math.max(0, Math.round(now() - targetAt));
    const feedback: EarDegreeFeedback = {
      status: ok ? 'correct' : 'wrong',
      answered: a.degree,
      answeredLabel: a.label,
      source,
      correctDegree: p.answerDegree,
      reactionMs,
      skipped: false,
    };
    const history = record(p, feedback, ok ? { kind: 'correct', reactionMs } : { kind: 'wrong' });
    set({
      feedback,
      history,
      phase: 'answered',
      score: summarize(acc),
      streak: acc.streak,
      progress: { ...state.progress, current: state.progress.current + 1 },
    });
    if (ok && state.config.autoNext) {
      clearTimerSafe();
      timer = setTimer(() => {
        timer = null;
        advance();
      }, autoAdvanceMs);
    }
  };

  const advance = () => {
    if (state.status !== 'running') return;
    const total = state.config.count;
    if (total !== undefined && state.progress.current >= total) {
      finish();
      return;
    }
    const p = nextEarPrompt(state.config, questionIndex, rng, state.prompt, makeId, picker());
    if (!p) {
      set({ invalidConfig: true });
      finish();
      return;
    }
    showQuestion(p);
  };

  const finish = () => {
    cancelPlayback();
    audio.stopAll();
    unsubscribe?.();
    unsubscribe = null;
    const sid = sessionId;
    sessionId = null;
    if (sid) {
      const stats = summarize(acc);
      const endedAt = wallNow();
      queue.run((p) => p.endSession(sid, stats, endedAt));
    }
    set({
      status: summarize(acc).total === 0 ? 'idle' : 'finished',
      cadencePlaying: false,
    });
  };

  const start = () => {
    if (state.status === 'running') finish();
    void audio.ensureAudio().catch(() => undefined);
    questionIndex = 0;
    const sid = makeId();
    if (state.config.adaptive === true) mastery.load();
    const first = nextEarPrompt(state.config, 0, rng, null, makeId, picker());
    if (!first) {
      set({ invalidConfig: true });
      return;
    }
    acc = EMPTY_SCORE;
    sessionId = sid;
    const startedAt = wallNow();
    const config = configToJson(state.config);
    queue.run((p) => p.startSession({ id: sid, feature: 'earDegree', config, startedAt }));
    unsubscribe?.();
    unsubscribe = bus.subscribe((e) => {
      if (e.type === 'noteon' && e.note !== undefined) api.answerNote(e.note);
    });
    set({
      status: 'running',
      score: summarize(acc),
      streak: 0,
      history: [],
      invalidConfig: false,
      progress: { current: 0, total: state.config.count ?? null },
    });
    showQuestion(first);
  };

  const api: EarDegreeController = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    next() {
      if (state.status !== 'running') {
        start();
        return;
      }
      const p = state.prompt;
      if (p && state.phase !== 'answered') {
        const feedback: EarDegreeFeedback = {
          ...IDLE_EAR_FEEDBACK,
          status: 'wrong',
          correctDegree: p.answerDegree,
          skipped: true,
        };
        const history = record(p, feedback, { kind: 'skipped' });
        set({
          feedback,
          history,
          score: summarize(acc),
          streak: acc.streak,
          progress: { ...state.progress, current: state.progress.current + 1 },
        });
      }
      clearTimerSafe();
      advance();
    },
    replay() {
      if (state.status !== 'running' || !state.prompt) return;
      replays++;
      playQuestion(false);
    },
    replayCadence() {
      if (state.status !== 'running' || !state.prompt) return;
      replays++;
      playQuestion(true);
    },
    answer(degree) {
      const p = state.prompt;
      if (!p) return;
      evaluate(answerFromButton(degree, p.key, p.minorScale), 'keys');
    },
    answerNote(midi) {
      const p = state.prompt;
      if (!p) return;
      const a = answerFromMidi(midi, p.key, p.minorScale);
      if (a) evaluate(a, 'midi');
    },
    stop() {
      if (state.status === 'running') finish();
    },
    setConfig(config) {
      set({
        config,
        invalidConfig: !isValidEarConfig(config),
        progress: { ...state.progress, total: config.count ?? null },
      });
    },
    dispose() {
      if (state.status === 'running') finish();
      cancelPlayback();
      unsubscribe?.();
      unsubscribe = null;
    },
    whenIdle: () => Promise.all([queue.whenIdle(), mastery.whenIdle()]).then(() => undefined),
  };
  return api;
}
