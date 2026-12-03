import { useEffect, useRef, useState } from 'react';
import { KEY_NAMES, strings, t } from '@/content';
import { prettyNote } from '@/engine';
import { midiToLabel, useMidiInput } from '@/io';
import { useSettings } from '@/store/settings';
import { hasModifier, isTypingTarget } from '../shared/keyboard';
import type {
  PlayProgress,
  ProgressionQuizApi,
  ProgressionQuizConfig,
  ProgressionQuizFeedback,
  ProgressionQuizPrompt,
  QuizAnswerMode,
} from './contract';
import { defaultProgressionQuizConfig, QUIZABLE_PROGRESSIONS } from './generator';
import { useProgressionQuiz } from './useProgressionQuiz';

const MODES: readonly QuizAnswerMode[] = ['choice', 'play'];
const COUNTS: readonly (number | undefined)[] = [5, 10, 20, undefined];
const TEMPOS: readonly number[] = [60, 80, 100, 120];

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** 'Digit3' / 'Numpad3' → 2 (0-based option index, keys 1–9), else null. */
function optionFromCode(code: string): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? Number(m[1]) - 1 : null;
}

/** 1–N = choose, Space = replay, Enter = start/next, Esc = stop. */
function useQuizShortcuts(api: ProgressionQuizApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifier(e) || isTypingTarget(e.target)) return;
      const a = apiRef.current;
      const option = optionFromCode(e.code);
      if (option !== null && a.status === 'running' && a.config.answerMode === 'choice') {
        e.preventDefault();
        a.choose(option);
      } else if (e.code === 'Space') {
        e.preventDefault();
        a.replay();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        a.next();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        a.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Held keys line, isolated so per-note changes re-render only this component (BUG-007). */
function HeldNotesLine() {
  const midi = useMidiInput();
  return (
    <section>
      <p>
        {t(strings.device.notesHeld, {
          notes: midi.heldNotes.map((n) => midiToLabel(n)).join(' ') || '–',
        })}
      </p>
      {midi.inputs.length === 0 && <p>{strings.home.deviceWarning}</p>}
    </section>
  );
}

function revealText(prompt: ProgressionQuizPrompt): string {
  const correct = prompt.options[prompt.correctIndex];
  const inKey = t(strings.quiz.showInKey, {
    key: prompt.keyDisplay,
    chords: prompt.chordsDisplay.join(' – '),
  });
  return correct ? `${correct.name} (${correct.label}) · ${inKey}` : inKey;
}

function feedbackText(f: ProgressionQuizFeedback, prompt: ProgressionQuizPrompt): string {
  if (f.status === 'idle') return '';
  if (f.skipped) return strings.drill.skipped;
  if (f.status === 'correct') {
    const ms =
      f.reactionMs === null ? '' : ` ${t(strings.common.milliseconds, { n: f.reactionMs })}`;
    return `${strings.feedback.correctIcon} ${strings.feedback.correct}${ms}`;
  }
  const chosen = f.chosenIndex === null ? null : prompt.options[f.chosenIndex];
  const given = chosen ? ` — ${t(strings.feedback.youAnswered, { answer: chosen.label })}` : '';
  return `${strings.feedback.wrongIcon} ${strings.feedback.wrong}${given}`;
}

function PlayBackPanel({ progress, answered }: { progress: PlayProgress; answered: boolean }) {
  const last = progress.lastTry;
  return (
    <div>
      <p>{strings.quiz.playBack}</p>
      <p data-testid="quiz-play-progress">
        {t(strings.quiz.playBackProgress, {
          current: Math.min(progress.current + 1, progress.total),
          total: progress.total,
        })}
        {progress.wrongTries > 0 && ` · ${strings.feedback.wrongIcon} ${progress.wrongTries}`}
      </p>
      {last && (
        <p data-testid="quiz-last-try">
          {last.ok
            ? `${strings.feedback.correctIcon} ${last.expectedDisplay}`
            : `${strings.feedback.wrongIcon} ${strings.feedback.wrong}${
                answered
                  ? ` — ${t(strings.feedback.answerWas, { answer: last.expectedDisplay })}`
                  : ''
              }`}
        </p>
      )}
    </div>
  );
}

/** Unstyled, fully playable Đố vòng hòa âm screen (T-070). */
export function ProgressionQuizRaw() {
  const [config, setConfig] = useState<ProgressionQuizConfig>(() =>
    defaultProgressionQuizConfig(useSettings.getState().preferredKeys),
  );
  const quiz = useProgressionQuiz(config);
  useQuizShortcuts(quiz);
  const running = quiz.status === 'running';
  const { prompt, feedback, score } = quiz;
  const answered = quiz.phase === 'answered';

  return (
    // <section>, not <main>: the App shell already provides <main id="main"> (BUG-008).
    <section aria-labelledby="quiz-title">
      <h1 id="quiz-title">{strings.quiz.title}</h1>
      <p>{strings.quiz.subtitle}</p>

      <section aria-label={strings.common.settings}>
        <fieldset disabled={running}>
          <legend>{strings.quiz.answerModeLabel}</legend>
          {MODES.map((mode) => (
            <label key={mode}>
              <input
                type="radio"
                name="quiz-mode"
                checked={config.answerMode === mode}
                onChange={() => setConfig({ ...config, answerMode: mode })}
              />
              {strings.quiz.answerModes[mode]}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.minor.modesLabel}</legend>
          {(['major', 'minor'] as const).map((m) => {
            const modes =
              config.modes && config.modes.length > 0 ? config.modes : ['major' as const];
            return (
              <label key={m}>
                <input
                  type="checkbox"
                  checked={modes.includes(m)}
                  onChange={() => setConfig({ ...config, modes: toggle(modes, m) })}
                />
                {m === 'minor' ? strings.minor.minorKey : strings.minor.majorKey}
              </label>
            );
          })}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.quiz.progressionsLabel}</legend>
          {QUIZABLE_PROGRESSIONS.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={config.progressionIds.includes(p.id)}
                onChange={() =>
                  setConfig({ ...config, progressionIds: toggle(config.progressionIds, p.id) })
                }
              />
              {p.label} · {p.name}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.ear.keysPool}</legend>
          {KEY_NAMES.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={config.keys.includes(k)}
                onChange={() => setConfig({ ...config, keys: toggle(config.keys, k) })}
              />
              {prettyNote(k)}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.rhythm.tempo}</legend>
          {TEMPOS.map((bpm) => (
            <label key={bpm}>
              <input
                type="radio"
                name="quiz-bpm"
                checked={config.bpm === bpm}
                onChange={() => setConfig({ ...config, bpm })}
              />
              {t(strings.common.bpm, { n: bpm })}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.drill.questionCount}</legend>
          {COUNTS.map((n) => (
            <label key={n ?? 'endless'}>
              <input
                type="radio"
                name="quiz-count"
                checked={config.count === n}
                onChange={() => setConfig({ ...config, count: n })}
              />
              {n ?? strings.ear.endless}
            </label>
          ))}
        </fieldset>
        {quiz.invalidConfig && <p role="alert">{strings.quiz.chooseAtLeastTwo}</p>}
      </section>

      <section aria-live="polite">
        {prompt && quiz.status !== 'idle' && (
          <>
            <p>
              {t(strings.common.keyOf, { key: prompt.keyDisplay })}
              {quiz.progress.total !== null &&
                ` · ${t(strings.common.question, {
                  current: Math.min(
                    quiz.progress.current + (answered ? 0 : 1),
                    quiz.progress.total,
                  ),
                  total: quiz.progress.total,
                })}`}
            </p>
            <p data-testid="quiz-status">
              {quiz.playing
                ? `${strings.quiz.playing}${
                    quiz.playingIndex !== null
                      ? ` ${t(strings.common.of, {
                          current: quiz.playingIndex + 1,
                          total: prompt.chords.length,
                        })}`
                      : ''
                  }`
                : strings.quiz.question}
            </p>

            {config.answerMode === 'choice' ? (
              <ol>
                {prompt.options.map((o, i) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      disabled={!running || answered}
                      aria-pressed={feedback.chosenIndex === i}
                      onClick={() => quiz.choose(i)}
                    >
                      {i + 1}. {o.label} · {o.name}
                      {answered && i === prompt.correctIndex && ` ${strings.feedback.correctIcon}`}
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              quiz.playProgress && (
                <>
                  <PlayBackPanel progress={quiz.playProgress} answered={answered} />
                  {running && <HeldNotesLine />}
                </>
              )
            )}

            <p data-testid="quiz-feedback">{feedbackText(feedback, prompt)}</p>
            {answered && <p data-testid="quiz-reveal">{revealText(prompt)}</p>}
          </>
        )}
        {quiz.status === 'finished' && <p>{strings.common.sessionDone}</p>}
      </section>

      <section aria-label={strings.common.score}>
        <p>
          {t(strings.common.correctCount, { n: score.correct, total: score.total })} ·{' '}
          {strings.common.accuracy}:{' '}
          {t(strings.common.percent, { n: Math.round(score.accuracy * 100) })}
          {score.avgReactionMs !== null &&
            ` · ${t(strings.common.averageTime, { ms: score.avgReactionMs })}`}
        </p>
        <p>
          {strings.common.streak}: {quiz.streak} ·{' '}
          {t(strings.feedback.streakCount, { n: score.bestStreak })}
        </p>
      </section>

      <section>
        {!running ? (
          <button type="button" onClick={quiz.start} disabled={quiz.invalidConfig}>
            {quiz.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
          </button>
        ) : (
          <>
            <button type="button" onClick={quiz.replay}>
              {strings.quiz.playAgain} (Space)
            </button>
            <button type="button" onClick={quiz.playBassOnly}>
              {strings.quiz.playBassOnly}
            </button>
            {!answered && (
              <button type="button" onClick={quiz.reveal}>
                {strings.common.skip}
              </button>
            )}
            <button type="button" onClick={quiz.next}>
              {strings.common.next} (Enter)
            </button>
            <button type="button" onClick={quiz.stop}>
              {strings.common.stop} (Esc)
            </button>
          </>
        )}
      </section>

      {quiz.history.length > 0 && (
        <section aria-label={strings.common.recentHistory}>
          <h2>{strings.common.recentHistory}</h2>
          <ol>
            {quiz.history.map((h, i) => (
              <li key={`${h.promptId}-${i}`}>
                {h.ok ? strings.feedback.correctIcon : strings.feedback.wrongIcon} {h.keyDisplay} ·{' '}
                {h.label}
                {h.chosenLabel !== null && !h.ok && ` (${h.chosenLabel})`}
              </li>
            ))}
          </ol>
        </section>
      )}
      {quiz.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
    </section>
  );
}
