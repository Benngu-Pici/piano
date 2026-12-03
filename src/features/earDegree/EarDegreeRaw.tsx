import { useEffect, useRef, useState } from 'react';
import { KEY_NAMES, strings, t } from '@/content';
import { midiToNoteName, prettyNote, type DegreeNumber } from '@/engine';
import { useSettings } from '@/store/settings';
import { degreeFromCode, hasModifier, isTypingTarget } from '../shared/keyboard';
import type { EarDegreeApi, EarDegreeConfig, EarDegreeFeedback, EarLevel } from './contract';
import { ALL_DEGREES, defaultEarDegreeConfig, rangeOf } from './generator';
import { useEarDegree } from './useEarDegree';

const LEVELS: readonly EarLevel[] = ['note', 'bass', 'chord'];
const COUNTS: readonly (number | undefined)[] = [10, 20, 50, undefined];

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** Space = replay, 1–7 = answer, Enter = start/next, Esc = stop. */
function useEarShortcuts(api: EarDegreeApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifier(e) || isTypingTarget(e.target)) return;
      const a = apiRef.current;
      const degree = degreeFromCode(e.code);
      if (degree !== null && a.status === 'running') {
        e.preventDefault();
        a.answer(degree);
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

function feedbackText(f: EarDegreeFeedback, revealLabel: string): string {
  if (f.status === 'idle') return '';
  const correct = f.correctDegree ?? 1;
  const answer = t(strings.ear.answerDegree, {
    degree: correct,
    name: `${strings.theory.degreeNames[correct]} · ${revealLabel}`,
  });
  if (f.skipped) return `${strings.ear.skipped} — ${answer}`;
  if (f.status === 'correct') {
    const ms =
      f.reactionMs === null ? '' : ` ${t(strings.common.milliseconds, { n: f.reactionMs })}`;
    return `${strings.feedback.correctIcon} ${strings.feedback.correct}${ms} — ${answer}`;
  }
  const given =
    f.answeredLabel !== null && f.answeredLabel !== String(f.answered)
      ? t(strings.ear.outOfScale, { label: f.answeredLabel })
      : String(f.answered ?? '');
  return `${strings.feedback.wrongIcon} ${strings.feedback.wrong} — ${t(strings.feedback.youAnswered, { answer: given })} · ${answer}`;
}

/** Unstyled, fully playable Nghe bậc screen (T-052). Styling comes in T-031. */
export function EarDegreeRaw() {
  const [config, setConfig] = useState<EarDegreeConfig>(() =>
    defaultEarDegreeConfig('note', useSettings.getState().preferredKeys),
  );
  const ear = useEarDegree(config);
  useEarShortcuts(ear);
  const running = ear.status === 'running';
  const { prompt, feedback, score } = ear;
  const range = rangeOf(config);
  const question =
    config.level === 'bass'
      ? strings.ear.questionBass
      : config.level === 'chord'
        ? strings.ear.questionChord
        : strings.ear.question;

  return (
    // <section>, not <main>: the App shell already provides <main id="main"> (BUG-008).
    <section aria-labelledby="ear-title">
      <h1 id="ear-title">{strings.ear.title}</h1>
      <p>{strings.ear.subtitle}</p>

      <section aria-label={strings.common.settings}>
        <fieldset disabled={running}>
          <legend>{strings.ear.modeLabel}</legend>
          {LEVELS.map((level) => (
            <label key={level}>
              <input
                type="radio"
                name="ear-level"
                checked={config.level === level}
                onChange={() => setConfig({ ...config, level, range: undefined })}
              />
              {strings.ear.modes[level]}
            </label>
          ))}
          <p>
            {t(strings.ear.range, {
              low: prettyNote(midiToNoteName(range.low)),
              high: prettyNote(midiToNoteName(range.high)),
            })}
          </p>
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.minor.keyMode}</legend>
          {(['major', 'minor'] as const).map((m) => (
            <label key={m}>
              <input
                type="radio"
                name="ear-key-mode"
                checked={config.mode === m}
                onChange={() => setConfig({ ...config, mode: m })}
              />
              {m === 'minor' ? strings.minor.minorKey : strings.minor.majorKey}
            </label>
          ))}
          {config.mode === 'minor' &&
            (['natural', 'harmonic'] as const).map((sc) => (
              <label key={sc}>
                <input
                  type="radio"
                  name="ear-minor-scale"
                  checked={(config.minorScale ?? 'natural') === sc}
                  onChange={() => setConfig({ ...config, minorScale: sc })}
                />
                {strings.minor[sc]}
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
          <legend>{strings.ear.degreesLabel}</legend>
          {ALL_DEGREES.map((d) => {
            const current = config.degrees ?? ALL_DEGREES;
            return (
              <label key={d}>
                <input
                  type="checkbox"
                  checked={current.includes(d)}
                  onChange={() => setConfig({ ...config, degrees: toggle(current, d) })}
                />
                {d}
              </label>
            );
          })}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.drill.questionCount}</legend>
          {COUNTS.map((n) => (
            <label key={n ?? 'endless'}>
              <input
                type="radio"
                name="ear-count"
                checked={config.count === n}
                onChange={() => setConfig({ ...config, count: n })}
              />
              {n ?? strings.ear.endless}
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={config.autoNext}
              onChange={(e) => setConfig({ ...config, autoNext: e.target.checked })}
            />
            {strings.ear.autoNext}
          </label>
        </fieldset>
        {ear.invalidConfig && <p role="alert">{strings.ear.noSelection}</p>}
      </section>

      <section aria-live="polite">
        {prompt && ear.status !== 'idle' && (
          <>
            <p>
              {t(strings.common.keyOf, { key: prompt.keyDisplay })}
              {ear.progress.total !== null &&
                ` · ${t(strings.common.question, {
                  current: Math.min(ear.progress.current + 1, ear.progress.total),
                  total: ear.progress.total,
                })}`}
            </p>
            {prompt.keyChanged && ear.phase === 'listening' && (
              <p>{t(strings.ear.keyChanged, { key: prompt.keyDisplay })}</p>
            )}
            {prompt.mode === 'minor' && ear.cadencePlaying && <p>{strings.minor.cadenceHint}</p>}
            <p data-testid="ear-status" style={{ fontSize: 48 }}>
              {ear.cadencePlaying
                ? strings.ear.playingCadence
                : ear.phase === 'listening'
                  ? strings.ear.listen
                  : question}
            </p>
            <p>{strings.ear.answerWithKeys}</p>
            <div>
              {ALL_DEGREES.map((d: DegreeNumber) => (
                <button
                  key={d}
                  type="button"
                  disabled={ear.phase !== 'answering'}
                  onClick={() => ear.answer(d)}
                >
                  {t(strings.ear.degreeButton, { n: d })}
                </button>
              ))}
            </div>
            <p data-testid="ear-feedback">{feedbackText(feedback, prompt.targetLabel)}</p>
          </>
        )}
        {ear.status === 'finished' && <p>{strings.common.sessionDone}</p>}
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
          {strings.common.streak}: {ear.streak} ·{' '}
          {t(strings.feedback.streakCount, { n: score.bestStreak })}
        </p>
      </section>

      <section>
        {!running ? (
          <button type="button" onClick={ear.start} disabled={ear.invalidConfig}>
            {ear.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
          </button>
        ) : (
          <>
            <button type="button" onClick={ear.replay}>
              {strings.ear.replayQuestion} (Space)
            </button>
            <button type="button" onClick={ear.replayCadence}>
              {strings.ear.replayCadence}
            </button>
            <button type="button" onClick={ear.next}>
              {strings.common.next} (Enter)
            </button>
            <button type="button" onClick={ear.stop}>
              {strings.common.stop} (Esc)
            </button>
          </>
        )}
      </section>

      {ear.history.length > 0 && (
        <ol>
          {ear.history.map((h, i) => (
            <li key={`${h.promptId}-${i}`}>
              {h.ok ? strings.feedback.correctIcon : strings.feedback.wrongIcon} {h.keyDisplay} ·{' '}
              {t(strings.theory.degree, { n: h.degree })}
              {h.answered !== null && !h.ok && ` (${h.answered})`}
            </li>
          ))}
        </ol>
      )}
      {ear.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
    </section>
  );
}
