import {
  createChordCapture,
  midiBus,
  subscribeMicChroma,
  type CapturedChord,
  type ChordCapture,
  type NoteBus,
} from '@/io';
import { chordPitchClasses, keyToString, prettyChord } from '@/engine';
import { getSettings, type InputSource } from '@/store/settings';
import { progItem } from '../shared/adaptive';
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
import { ioQuizAudio, type QuizAudio } from './audio';
import { upperSymbol } from './voicing';
import type { Progression } from '@/content';
import type {
  PlayProgress,
  ProgressionQuizConfig,
  ProgressionQuizFeedback,
  ProgressionQuizHistoryItem,
  ProgressionQuizPrompt,
  ProgressionQuizState,
} from './contract';
import {
  isCorrectChoice,
  isCorrectPlayedChord,
  isPlayGradable,
  isValidQuizConfig,
  nextQuizPrompt,
} from './generator';

export interface ProgressionQuizDeps {
  /** Note source (default the shared midiBus). */
  bus?: NoteBus;
  audio?: QuizAudio;
  /** Monotonic clock (ms), same base as NoteEvent.time (default performance.now). */
  now?: () => number;
  /** Wall clock for stored rows (default Date.now). */
  wallNow?: () => number;
  rng?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Chord capture window (default settings.captureWindowMs, read at start). */
  getWindowMs?: () => number;
  /** `null` disables persistence. Default Dexie. */
  persistence?: FeaturePersistence | null;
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
}

export interface ProgressionQuizController {
  getState(): ProgressionQuizState;
  subscribe(listener: () => void): () => void;
  start(): void;
  next(): void;
  replay(): void;
  playBassOnly(): void;
  choose(index: number): void;
  submitChord(notes: readonly number[]): void;
  reveal(): void;
  stop(): void;
  setConfig(config: ProgressionQuizConfig): void;
  /** Switches the input source (the hook forwards settings changes); re-attaches input. */
  setInputSource(source: InputSource): void;
  /** Detaches input/audio; ends a running session. */
  dispose(): void;
  /** Resolves when pending DB writes settle. */
  whenIdle(): Promise<void>;
}

export const IDLE_QUIZ_FEEDBACK: Readonly<ProgressionQuizFeedback> = {
  status: 'idle',
  chosenIndex: null,
  correctIndex: null,
  source: null,
  reactionMs: null,
  skipped: false,
  wrongTries: 0,
};

function configToJson(c: ProgressionQuizConfig): JsonObject {
  return {
    progressionIds: [...c.progressionIds],
    keys: [...c.keys],
    ...(c.modes !== undefined && { modes: [...c.modes] }),
    answerMode: c.answerMode,
    bpm: c.bpm,
    beatsPerChord: c.beatsPerChord,
    choicesCount: c.choicesCount,
    count: c.count ?? null,
    ...(c.checkpointWeek !== undefined && { checkpointWeek: c.checkpointWeek }),
    playBass: c.playBass,
    adaptive: c.adaptive ?? false,
  };
}

/** One graded chord of play mode, stored in the attempt row. */
interface ChordTryRow {
  index: number;
  ok: boolean;
  played: number[];
}

/**
 * Framework-free Đố vòng engine: playback, choice/play grading, per-question scoring and
 * persistence. MIDI is captured here (bus + chord capture); listeners are notified once per
 * graded chord / playback chord, never per note.
 */
export function createProgressionQuizController(
  initialConfig: ProgressionQuizConfig,
  deps: ProgressionQuizDeps = {},
): ProgressionQuizController {
  const bus = deps.bus ?? midiBus;
  const audio = deps.audio ?? ioQuizAudio;
  const now = deps.now ?? (() => performance.now());
  const wallNow = deps.wallNow ?? (() => Date.now());
  const rng = deps.rng ?? Math.random;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const getWindowMs = deps.getWindowMs ?? (() => getSettings().captureWindowMs);
  const historySize = deps.historySize ?? 20;
  const makeId = deps.makeId ?? createId;
  const getInputSource = deps.getInputSource ?? (() => getSettings().inputSource);
  const subscribeChroma = deps.subscribeChroma ?? subscribeMicChroma;
  const getMicThreshold = deps.getMicChordThreshold ?? (() => getSettings().micChordThreshold);
  const mastery = createMasteryTracker(
    ['prog'],
    // default follows persistence: Dexie only when persistence is the default Dexie one
    deps.mastery !== undefined
      ? deps.mastery
      : deps.persistence === undefined
        ? dbMasteryStore
        : null,
  );
  const initialSource = getInputSource();

  const listeners = new Set<() => void>();
  let state: ProgressionQuizState = {
    status: 'idle',
    phase: 'answering',
    playing: false,
    playingIndex: null,
    prompt: null,
    feedback: IDLE_QUIZ_FEEDBACK,
    playProgress: null,
    score: summarize(EMPTY_SCORE),
    streak: 0,
    history: [],
    progress: { current: 0, total: initialConfig.count ?? null },
    invalidConfig: !isValidQuizConfig(initialConfig),
    storageError: false,
    config: initialConfig,
    inputSource: initialSource,
    chromaPlay: initialSource === 'mic' && initialConfig.answerMode === 'play',
  };
  const set = (patch: Partial<ProgressionQuizState>) => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };

  const queue = createPersistenceQueue(
    deps.persistence === undefined ? dbPersistence : deps.persistence,
    (err) => {
      console.warn('[progressionQuiz] storage error', err);
      if (!state.storageError) set({ storageError: true });
    },
  );

  let acc: ScoreAccumulator = EMPTY_SCORE;
  let sessionId: string | null = null;
  let shownAt = 0;
  let replays = 0;
  let bassReplays = 0;
  let chordTries: ChordTryRow[] = [];
  let playToken = 0;
  let stopPlayback: (() => void) | null = null;
  let capture: ChordCapture | null = null;
  let unsubscribe: (() => void) | null = null;
  const pressed = new Set<number>();

  /* ---------------- playback ---------------- */

  const cancelPlayback = () => {
    playToken++;
    stopPlayback?.();
    stopPlayback = null;
  };

  const play = (chords: number[][]) => {
    cancelPlayback();
    const token = playToken;
    const c = state.config;
    const handle = audio.playSequence(chords, c.bpm, c.beatsPerChord, (i) => {
      if (token === playToken && state.playingIndex !== i) set({ playingIndex: i });
    });
    stopPlayback = handle.stop;
    set({ playing: true, playingIndex: null });
    void handle.done.then(() => {
      if (token !== playToken) return;
      stopPlayback = null;
      set({ playing: false, playingIndex: null });
    });
  };

  const silence = () => {
    cancelPlayback();
    if (state.playing || state.playingIndex !== null) set({ playing: false, playingIndex: null });
  };

  /* ---------------- input ---------------- */

  const expectedSymbol = (): string | null => {
    const p = state.prompt;
    const pp = state.playProgress;
    if (!p || !pp || state.phase !== 'answering') return null;
    return p.chords[pp.current] ?? null;
  };

  const onChord = (chord: CapturedChord) => {
    gradeChord(chord.notes, chord.lastAt);
  };

  /** Mic + play mode: chord i is accepted once its chroma is held above the threshold. */
  const attachChroma = () => {
    const hold = createChromaHold({ threshold: getMicThreshold(), holdMs: deps.micHoldMs });
    let pcsFor = '';
    let pcs: number[] = [];
    unsubscribe = subscribeChroma((f) => {
      if (state.config.answerMode !== 'play') return;
      const symbol = expectedSymbol();
      const p = state.prompt;
      if (!symbol || !p || state.status !== 'running') return;
      const target = `${p.id}:${state.playProgress?.current ?? 0}`;
      if (pcsFor !== target) {
        pcsFor = target;
        pcs = chordPitchClasses(upperSymbol(symbol));
        hold.reset();
      }
      const reachedAt = hold.feed(f, pcs);
      if (reachedAt !== null) applyChordTry(true, [], reachedAt);
    });
  };

  const attachInput = () => {
    detachInput();
    if (state.inputSource === 'mic') {
      attachChroma();
      return;
    }
    const c = createChordCapture({ windowMs: getWindowMs(), onChord, now, setTimer, clearTimer });
    capture = c;
    unsubscribe = bus.subscribe((e) => {
      if (state.config.answerMode !== 'play') return;
      c.handle(e);
      if (e.note === undefined) return;
      if (e.type === 'noteoff') {
        pressed.delete(e.note);
        return;
      }
      if (e.type !== 'noteon') return;
      pressed.add(e.note);
      // Early grade: held keys already form the expected chord → don't wait for the window.
      const symbol = expectedSymbol();
      if (!symbol || !c.pending || pressed.size < 3) return;
      const notes = [...pressed];
      if (isPlayGradable(notes) && isCorrectPlayedChord(notes, symbol)) c.flush();
    });
  };

  const detachInput = () => {
    unsubscribe?.();
    unsubscribe = null;
    capture?.dispose();
    capture = null;
    pressed.clear();
  };

  /* ---------------- scoring ---------------- */

  const record = (
    prompt: ProgressionQuizPrompt,
    feedback: ProgressionQuizFeedback,
    outcome: AttemptOutcome,
  ): ProgressionQuizHistoryItem[] => {
    acc = applyOutcome(acc, outcome);
    const at = wallNow();
    const ok = feedback.status === 'correct';
    mastery.record(progItem(prompt.progressionId), ok, at);
    const chosen = feedback.chosenIndex === null ? null : prompt.options[feedback.chosenIndex];
    const sid = sessionId;
    const detail: JsonObject = {
      mode: state.config.answerMode,
      chosenId: chosen?.id ?? null,
      options: prompt.options.map((o) => o.id),
      skipped: feedback.skipped,
      wrongTries: feedback.wrongTries,
      chordTries: chordTries.map((t) => ({ index: t.index, ok: t.ok, played: t.played })),
      replays,
      bassReplays,
    };
    queue.run((p) =>
      p.recordAttempt({
        feature: 'progressionQuiz',
        sessionId: sid,
        at,
        prompt: {
          progressionId: prompt.progressionId,
          key: keyToString(prompt.key),
          mode: prompt.mode,
          degrees: prompt.degrees,
          chords: prompt.chords,
        },
        ok,
        reactionMs: feedback.reactionMs,
        detail,
      }),
    );
    const item: ProgressionQuizHistoryItem = {
      promptId: prompt.id,
      progressionId: prompt.progressionId,
      label: prompt.options[prompt.correctIndex]?.label ?? prompt.degrees.join('–'),
      keyDisplay: prompt.keyDisplay,
      chosenLabel: chosen?.label ?? null,
      ok,
      skipped: feedback.skipped,
      reactionMs: feedback.reactionMs,
      at,
    };
    return [item, ...state.history].slice(0, historySize);
  };

  /** Ends the current question with `feedback` and shows the reveal. */
  const conclude = (
    prompt: ProgressionQuizPrompt,
    feedback: ProgressionQuizFeedback,
    outcome: AttemptOutcome,
    extra: Partial<ProgressionQuizState> = {},
  ) => {
    const history = record(prompt, feedback, outcome);
    if (capture) capture.reset();
    pressed.clear();
    set({
      ...extra,
      feedback,
      history,
      phase: 'answered',
      score: summarize(acc),
      streak: acc.streak,
      progress: { ...state.progress, current: state.progress.current + 1 },
    });
  };

  const reactionSince = (at: number) => Math.max(0, Math.round(at - shownAt));

  const gradeChord = (notes: readonly number[], at: number) => {
    const p = state.prompt;
    const pp = state.playProgress;
    if (state.status !== 'running' || !p || !pp || state.phase !== 'answering') return;
    if (state.config.answerMode !== 'play' || !isPlayGradable(notes)) return;
    const symbol = p.chords[pp.current];
    if (symbol === undefined) return;
    const played = [...new Set(notes)].sort((a, b) => a - b);
    applyChordTry(isCorrectPlayedChord(played, symbol), played, at);
  };

  /** Play mode: one chord try (from notes or mic chroma) on the expected chord. */
  const applyChordTry = (ok: boolean, played: number[], at: number) => {
    const p = state.prompt;
    const pp = state.playProgress;
    if (state.status !== 'running' || !p || !pp || state.phase !== 'answering') return;
    const symbol = p.chords[pp.current];
    if (symbol === undefined) return;
    chordTries.push({ index: pp.current, ok, played });
    const lastTry = { index: pp.current, ok, played, expectedDisplay: prettyChord(symbol) };
    if (!ok) {
      acc = applyWrongTry(acc);
      set({
        playProgress: { ...pp, wrongTries: pp.wrongTries + 1, lastTry },
        score: summarize(acc),
        streak: acc.streak,
      });
      return;
    }
    const progress: PlayProgress = { ...pp, current: pp.current + 1, lastTry };
    if (progress.current < progress.total) {
      set({ playProgress: progress });
      return;
    }
    const correct = pp.wrongTries === 0;
    const reactionMs = reactionSince(at);
    const feedback: ProgressionQuizFeedback = {
      ...IDLE_QUIZ_FEEDBACK,
      status: correct ? 'correct' : 'wrong',
      correctIndex: p.correctIndex,
      source: 'play',
      reactionMs,
      wrongTries: pp.wrongTries,
    };
    const goodTries = progress.total;
    conclude(
      p,
      feedback,
      correct
        ? { kind: 'correct', reactionMs, tries: goodTries }
        : { kind: 'wrong', tries: goodTries },
      { playProgress: progress },
    );
  };

  /** Ends an unanswered question (skip / give up / stop): wrong if a wrong chord was played. */
  const concludeUnanswered = () => {
    const p = state.prompt;
    if (!p || state.phase !== 'answering') return;
    const wrongTries = state.playProgress?.wrongTries ?? 0;
    const goodTries = state.playProgress?.current ?? 0;
    const feedback: ProgressionQuizFeedback = {
      ...IDLE_QUIZ_FEEDBACK,
      status: 'wrong',
      correctIndex: p.correctIndex,
      source: state.config.answerMode,
      skipped: true,
      wrongTries,
    };
    conclude(
      p,
      feedback,
      wrongTries > 0 ? { kind: 'wrong', tries: goodTries } : { kind: 'skipped', tries: goodTries },
    );
  };

  /* ---------------- flow ---------------- */

  const setSource = (source: InputSource) => {
    set({
      inputSource: source,
      chromaPlay: source === 'mic' && state.config.answerMode === 'play',
    });
  };

  /** Next prompt, picking the progression by mastery when `config.adaptive` (T-103). */
  const makePrompt = (prev: ProgressionQuizPrompt | null) => {
    const avoid = prev ? progItem(prev.progressionId) : null;
    const pick =
      state.config.adaptive === true
        ? (candidates: readonly Progression[]) => {
            const item = mastery.pick(
              candidates.map((c) => progItem(c.id)),
              wallNow(),
              rng,
              avoid,
            );
            return candidates.find((c) => progItem(c.id) === item) ?? null;
          }
        : undefined;
    return nextQuizPrompt(state.config, rng, prev, makeId, undefined, pick);
  };

  const showQuestion = (prompt: ProgressionQuizPrompt) => {
    replays = 0;
    bassReplays = 0;
    chordTries = [];
    capture?.reset();
    pressed.clear();
    shownAt = now();
    set({
      prompt,
      phase: 'answering',
      feedback: IDLE_QUIZ_FEEDBACK,
      playProgress:
        state.config.answerMode === 'play'
          ? { current: 0, total: prompt.chords.length, wrongTries: 0, lastTry: null }
          : null,
    });
    play(prompt.voicings);
  };

  const finish = () => {
    silence();
    audio.stopAll();
    detachInput();
    // Stopped after a wrong chord → that question counts as wrong (per-question scoring).
    if (state.phase === 'answering' && (state.playProgress?.wrongTries ?? 0) > 0)
      concludeUnanswered();
    const sid = sessionId;
    sessionId = null;
    if (sid) {
      const stats = summarize(acc);
      const endedAt = wallNow();
      queue.run((p) => p.endSession(sid, stats, endedAt));
    }
    set({ status: summarize(acc).total === 0 ? 'idle' : 'finished' });
  };

  const advance = () => {
    if (state.status !== 'running') return;
    const total = state.config.count;
    if (total !== undefined && state.progress.current >= total) {
      finish();
      return;
    }
    const p = makePrompt(state.prompt);
    if (!p) {
      set({ invalidConfig: true });
      finish();
      return;
    }
    showQuestion(p);
  };

  const start = () => {
    if (state.status === 'running') finish();
    void audio.ensureAudio().catch(() => undefined);
    const sid = makeId();
    const source = getInputSource();
    if (source !== state.inputSource) setSource(source);
    if (state.config.adaptive === true) mastery.load();
    const first = makePrompt(null);
    if (!first) {
      set({ invalidConfig: true });
      return;
    }
    acc = EMPTY_SCORE;
    sessionId = sid;
    const startedAt = wallNow();
    const config = configToJson(state.config);
    queue.run((p) => p.startSession({ id: sid, feature: 'progressionQuiz', config, startedAt }));
    attachInput();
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
      if (state.status !== 'running') {
        start();
        return;
      }
      concludeUnanswered();
      advance();
    },
    replay() {
      const p = state.prompt;
      if (state.status !== 'running' || !p) return;
      replays++;
      play(p.voicings);
    },
    playBassOnly() {
      const p = state.prompt;
      if (state.status !== 'running' || !p) return;
      bassReplays++;
      play(p.bassLine.map((n) => [n]));
    },
    choose(index) {
      const p = state.prompt;
      if (state.status !== 'running' || !p || state.phase !== 'answering') return;
      if (state.config.answerMode !== 'choice') return;
      if (!Number.isInteger(index) || index < 0 || index >= p.options.length) return;
      const ok = isCorrectChoice(p, index);
      const reactionMs = reactionSince(now());
      const feedback: ProgressionQuizFeedback = {
        ...IDLE_QUIZ_FEEDBACK,
        status: ok ? 'correct' : 'wrong',
        chosenIndex: index,
        correctIndex: p.correctIndex,
        source: 'choice',
        reactionMs,
      };
      conclude(p, feedback, ok ? { kind: 'correct', reactionMs } : { kind: 'wrong' });
    },
    submitChord(notes) {
      gradeChord(notes, now());
    },
    reveal() {
      if (state.status === 'running') concludeUnanswered();
    },
    stop() {
      if (state.status === 'running') finish();
    },
    setConfig(config) {
      set({
        config,
        invalidConfig: !isValidQuizConfig(config),
        progress: { ...state.progress, total: config.count ?? null },
        chromaPlay: state.inputSource === 'mic' && config.answerMode === 'play',
      });
    },
    setInputSource(source) {
      if (source === state.inputSource) return;
      setSource(source);
      if (state.status === 'running') attachInput();
    },
    dispose() {
      if (state.status === 'running') finish();
      cancelPlayback();
      detachInput();
    },
    whenIdle: () => Promise.all([queue.whenIdle(), mastery.whenIdle()]).then(() => undefined),
  };
}
