import { useEffect, useRef, useState } from 'react';
import { KEY_NAMES, type KeyName } from '@/content';
import {
  generateMelody,
  gradeMelody,
  type GeneratedMelody,
  type MelodyGrade,
  type MelodyLevelId,
} from '@/engine';
import { ensureAudio, midiBus, playNote, playSequence, type SequenceHandle } from '@/io';
import { useSettings } from '@/store/settings';
import { melodyItem } from '../shared/adaptive';
import { createMasteryTracker, dbMasteryStore } from '../shared/mastery';
import { createPersistenceQueue, createId, dbPersistence } from '../shared/persistence';
import { applyOutcome, EMPTY_SCORE, summarize } from '../shared/score';

interface Round {
  melody: GeneratedMelody;
  level: MelodyLevelId;
  key: KeyName;
  notes: number[];
  readyAt: number;
  grade: MelodyGrade | null;
}

interface MelodyOptions {
  levels: readonly MelodyLevelId[];
  keys?: readonly KeyName[];
  count?: number;
  checkpointWeek?: number;
  adaptive?: boolean;
}

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

export function useMelodyEcho(options: MelodyOptions) {
  const [phase, setPhase] = useState<'idle' | 'listening' | 'answer' | 'review'>('idle');
  const [round, setRound] = useState<Round | null>(null);
  const [score, setScore] = useState(() => summarize(EMPTY_SCORE));
  const [error, setError] = useState<'audio' | 'storage' | null>(null);
  const [queue] = useState(() => createPersistenceQueue(dbPersistence, () => setError('storage')));
  const [mastery] = useState(() =>
    createMasteryTracker(['melody'], dbMasteryStore, () => setError('storage')),
  );
  const session = useRef<{ id: string; score: typeof EMPTY_SCORE } | null>(null);
  const active = useRef<Round | null>(null);
  const accepting = useRef(false);
  const playback = useRef<SequenceHandle | null>(null);
  const playbackVersion = useRef(0);

  function finishSession() {
    const current = session.current;
    if (!current) return;
    session.current = null;
    const stats = summarize(current.score);
    const endedAt = Date.now();
    queue.run((p) => p.endSession(current.id, stats, endedAt));
  }

  useEffect(() => {
    const unsubscribe = midiBus.subscribe((event) => {
      const current = active.current;
      const input = useSettings.getState().inputSource;
      if (!accepting.current || !current || event.type !== 'noteon' || event.note === undefined)
        return;
      if (event.source !== (input === 'touch' ? 'pointer' : input)) return;
      if (current.notes.length >= current.melody.midi.length + 8) return;
      current.notes = [...current.notes, event.note];
      setRound({ ...current });
      if (event.source === 'keyboard') playNote(event.note, 0.22);
    });
    return () => {
      unsubscribe();
      playbackVersion.current += 1;
      playback.current?.stop();
      accepting.current = false;
      const current = session.current;
      session.current = null;
      if (current) {
        const stats = summarize(current.score);
        const at = Date.now();
        queue.run((p) => p.endSession(current.id, stats, at));
      }
    };
  }, [queue]);

  async function listen(current: Round, slow = false) {
    const version = ++playbackVersion.current;
    playback.current?.stop();
    accepting.current = false;
    setPhase('listening');
    setError(null);
    try {
      const audio = await ensureAudio();
      if (version !== playbackVersion.current) return;
      if (audio.state !== 'running') throw new Error('AudioContext is not running');
      const sequence = playSequence(
        current.melody.midi.map((note) => [note]),
        slow ? 90 : 135,
      );
      playback.current = sequence;
      await sequence.done;
      if (version !== playbackVersion.current) return;
      playback.current = null;
      current.readyAt = performance.now();
      accepting.current = true;
      setPhase('answer');
    } catch {
      if (version !== playbackVersion.current) return;
      setError('audio');
      setPhase('answer');
    }
  }

  function next() {
    if (!session.current) {
      if (options.adaptive) mastery.load();
      const current = { id: createId(), score: EMPTY_SCORE };
      session.current = current;
      setScore(summarize(EMPTY_SCORE));
      const startedAt = Date.now();
      queue.run((p) =>
        p.startSession({
          id: current.id,
          feature: 'melodyEcho',
          config: {
            levels: options.levels,
            count: options.count ?? null,
            checkpointWeek: options.checkpointWeek,
          },
          startedAt,
        }),
      );
    }
    const previousLevel = active.current?.level;
    const preferred =
      options.adaptive && options.levels.length > 1
        ? mastery.pick(
            options.levels.map(melodyItem),
            Date.now(),
            Math.random,
            previousLevel ? melodyItem(previousLevel) : null,
          )
        : null;
    const level =
      options.levels.find((item) => melodyItem(item) === preferred) ?? pick(options.levels);
    const key = pick(options.keys?.length ? options.keys : KEY_NAMES);
    const current: Round = {
      level,
      key,
      melody: generateMelody(level, key),
      notes: [],
      readyAt: 0,
      grade: null,
    };
    active.current = current;
    setRound({ ...current });
    void listen(current);
  }

  function replay(slow = false) {
    const current = active.current;
    if (!current || current.grade) return;
    current.notes = [];
    setRound({ ...current });
    void listen(current, slow);
  }

  function undo() {
    const current = active.current;
    if (!accepting.current || !current) return;
    current.notes = current.notes.slice(0, -1);
    setRound({ ...current });
  }

  function submit(skip = false) {
    const current = active.current;
    const currentSession = session.current;
    if (!current || !currentSession || !accepting.current) return;
    accepting.current = false;
    const grade = gradeMelody(current.melody.midi, skip ? [] : current.notes);
    const reactionMs = skip ? null : Math.max(0, performance.now() - current.readyAt);
    current.grade = grade;
    const at = Date.now();
    mastery.record(melodyItem(current.level), grade.correct, at);
    queue.run((p) =>
      p.recordAttempt({
        feature: 'melodyEcho',
        sessionId: currentSession.id,
        at,
        prompt: { level: current.level, key: current.key, notes: current.melody.midi },
        ok: grade.correct,
        reactionMs,
        detail: { notes: current.notes, accuracy: grade.accuracy, skipped: skip },
      }),
    );
    currentSession.score = applyOutcome(
      currentSession.score,
      skip
        ? { kind: 'skipped' }
        : grade.correct
          ? { kind: 'correct', reactionMs }
          : { kind: 'wrong' },
    );
    const stats = summarize(currentSession.score);
    setScore(stats);
    setRound({ ...current });
    setPhase('review');
    if (stats.total === options.count) finishSession();
  }

  function stop() {
    playbackVersion.current += 1;
    playback.current?.stop();
    playback.current = null;
    accepting.current = false;
    active.current = null;
    finishSession();
    setRound(null);
    setScore(summarize(EMPTY_SCORE));
    setPhase('idle');
  }

  return { round, phase, score, error, next, replay, undo, submit, stop };
}
