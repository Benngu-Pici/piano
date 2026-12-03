import { useEffect, useRef, useState } from 'react';
import { CHORD_QUALITIES, KEY_NAMES, strings, t, type ChordQuality } from '@/content';
import { prettyNote } from '@/engine';
import { isKeyboardFallbackEnabled, midiToLabel, useMidiInput } from '@/io';
import { useSettings } from '@/store/settings';
import { hasModifier, isTypingTarget } from '../shared/keyboard';
import { TouchQualityRaw } from '../shared/TouchQualityRaw';
import type {
  ChordDrillApi,
  ChordDrillConfig,
  ChordSequenceConfig,
  ChordSequenceState,
  DrillInversion,
} from './contract';
import { defaultChordDrillConfig } from './generator';
import { feedbackMessage } from './messages';
import { useChordDrill } from './useChordDrill';

const INVERSIONS: readonly DrillInversion[] = [0, 1, 2, 3];
const COUNTS: readonly (number | undefined)[] = [10, 20, 50, undefined];
const TIME_LIMITS: readonly (number | undefined)[] = [undefined, 3000, 5000, 10000];
const SEQUENCE_LENGTHS: readonly (ChordSequenceConfig['length'] | undefined)[] = [
  undefined,
  2,
  3,
  4,
];

/** Unstyled "Nối hợp âm" chain (T-125): chords, current one, smoothness per change, hint. */
function SequenceRaw({ seq, hintShown }: { seq: ChordSequenceState; hintShown: boolean }) {
  const vl = strings.voiceLeading;
  return (
    <section aria-label={vl.title} data-testid="drill-sequence">
      <p>
        {seq.keyDisplay} · {seq.progressionLabel} ·{' '}
        {t(vl.stepOf, {
          current: Math.min(seq.current + 1, seq.steps.length),
          total: seq.steps.length,
        })}
      </p>
      <ol>
        {seq.steps.map((step, i) => (
          <li key={i} aria-current={step.status === 'current' ? 'step' : undefined}>
            {step.status === 'correct' ? strings.feedback.correctIcon : ''} {step.display} (
            {step.token})
            {step.voiceLeading &&
              ` · ${vl.verdict[step.voiceLeading.verdict]} · ${t(vl.keptCommon, {
                kept: step.voiceLeading.keptCommonTones,
                possible: step.voiceLeading.possibleCommonTones,
              })} · ${t(vl.extraMotion, { n: step.voiceLeading.extraMovement })} · ${t(
                vl.suggestionValue,
                { voicing: step.voiceLeading.suggestion.map((n) => midiToLabel(n)).join(' ') },
              )}`}
          </li>
        ))}
      </ol>
      {hintShown && seq.hint.length > 0 && (
        <p>{t(vl.suggestionValue, { voicing: seq.hint.map((n) => midiToLabel(n)).join(' ') })}</p>
      )}
      {!seq.smoothnessGraded && <p>{strings.touch.midiOnlyHint}</p>}
    </section>
  );
}

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** Global shortcuts: Enter = start/next, Esc = stop, H = hint (not when H plays a note). */
function useDrillShortcuts(api: ChordDrillApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifier(e) || isTypingTarget(e.target)) return;
      const a = apiRef.current;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        a.next();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        a.stop();
      } else if (e.code === 'KeyH' && !isKeyboardFallbackEnabled()) {
        e.preventDefault();
        a.hint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/**
 * "Đang giữ: …" line + device warning. Isolated so that held-note changes re-render only this
 * component, not the whole drill screen (BUG-007).
 */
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

/** Unstyled, fully playable Chord Drill screen (T-051). Styling comes in T-031. */
export function ChordDrillRaw() {
  const [config, setConfig] = useState<ChordDrillConfig>(() =>
    defaultChordDrillConfig(useSettings.getState().preferredKeys),
  );
  const drill = useChordDrill(config);
  useDrillShortcuts(drill);

  const running = drill.status === 'running';
  const { prompt, feedback, score } = drill;

  return (
    // <section>, not <main>: the App shell already provides <main id="main"> (BUG-008).
    <section aria-labelledby="drill-title">
      <h1 id="drill-title">{strings.drill.title}</h1>
      <p>{strings.drill.subtitle}</p>

      <section aria-label={strings.drill.setupTitle}>
        <h2>{strings.drill.setupTitle}</h2>
        <fieldset disabled={running}>
          <legend>{strings.drill.keys}</legend>
          <label>
            <input
              type="checkbox"
              checked={config.keys.length === KEY_NAMES.length}
              onChange={(e) =>
                setConfig({ ...config, keys: e.target.checked ? [...KEY_NAMES] : [] })
              }
            />
            {strings.drill.allKeys}
          </label>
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
          <legend>{strings.drill.qualities}</legend>
          {CHORD_QUALITIES.map((q: ChordQuality) => (
            <label key={q}>
              <input
                type="checkbox"
                checked={config.qualities.includes(q)}
                onChange={() => setConfig({ ...config, qualities: toggle(config.qualities, q) })}
              />
              {strings.theory.qualitySymbols[q]}
            </label>
          ))}
        </fieldset>
        {/* T-106: mic grading cannot check inversions → picker disabled (note text: TODO content key) */}
        <fieldset
          disabled={running || !drill.inversionCheck}
          data-inversion-check={drill.inversionCheck}
        >
          <legend>{strings.drill.inversions}</legend>
          {INVERSIONS.map((i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={config.inversions.includes(i)}
                onChange={() => setConfig({ ...config, inversions: toggle(config.inversions, i) })}
              />
              {strings.theory.inversionsLong[i]}
            </label>
          ))}
          <p>{strings.drill.inversionNote}</p>
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.drill.questionCount}</legend>
          {COUNTS.map((n) => (
            <label key={n ?? 'endless'}>
              <input
                type="radio"
                name="drill-count"
                checked={config.count === n}
                onChange={() => setConfig({ ...config, count: n })}
              />
              {n ?? strings.drill.endless}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.drill.timeLimit}</legend>
          {TIME_LIMITS.map((ms) => (
            <label key={ms ?? 'none'}>
              <input
                type="radio"
                name="drill-limit"
                checked={config.timeLimitMs === ms}
                onChange={() => setConfig({ ...config, timeLimitMs: ms })}
              />
              {ms === undefined
                ? strings.drill.noLimit
                : t(strings.common.seconds, { n: ms / 1000 })}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{strings.voiceLeading.lengthLabel}</legend>
          {SEQUENCE_LENGTHS.map((n) => (
            <label key={n ?? 'off'}>
              <input
                type="radio"
                name="drill-sequence"
                checked={config.sequence?.length === n}
                onChange={() =>
                  setConfig({ ...config, sequence: n === undefined ? undefined : { length: n } })
                }
              />
              {n === undefined ? strings.common.off : t(strings.voiceLeading.lengthValue, { n })}
            </label>
          ))}
          <p>{strings.voiceLeading.instruction}</p>
        </fieldset>
        <label>
          <input
            type="checkbox"
            disabled={running}
            checked={config.touchQuality === true}
            onChange={(e) => setConfig({ ...config, touchQuality: e.target.checked })}
          />
          {strings.touch.title} ({strings.touch.midiOnly})
        </label>
        {drill.invalidConfig && <p role="alert">{strings.drill.noSelection}</p>}
      </section>

      <section aria-live="polite">
        {prompt && drill.status !== 'idle' ? (
          <>
            <p>
              {strings.drill.prompt}
              {drill.progress.total !== null &&
                ` · ${t(strings.common.question, {
                  current: Math.min(drill.progress.current + 1, drill.progress.total),
                  total: drill.progress.total,
                })}`}
            </p>
            <p data-testid="drill-prompt" style={{ fontSize: 96, margin: 0 }}>
              {prompt.display}
            </p>
            <p style={{ fontSize: 28 }}>{prompt.inversionLabel}</p>
            {drill.sequence && <SequenceRaw seq={drill.sequence} hintShown={drill.hintShown} />}
            {drill.hintShown && !drill.sequence && (
              <p>
                {strings.feedback.hintLabel}:{' '}
                {t(strings.drill.hintText, { notes: prompt.noteNames.join(' ') })}
              </p>
            )}
            <p data-testid="drill-feedback">
              {feedback.status === 'idle' ? strings.drill.waiting : feedbackMessage(feedback)}
            </p>
            {feedback.played.length > 0 && (
              <p>
                {t(strings.drill.played, {
                  notes: feedback.played.map((n) => midiToLabel(n)).join(' '),
                })}
              </p>
            )}
          </>
        ) : (
          <p>{strings.drill.subtitle}</p>
        )}
        {drill.status === 'finished' && <p>{strings.common.sessionDone}</p>}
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
          {strings.common.streak}: {drill.streak} ·{' '}
          {t(strings.feedback.streakCount, { n: score.bestStreak })}
        </p>
      </section>

      <section>
        {!running ? (
          <button type="button" onClick={drill.start} disabled={drill.invalidConfig}>
            {drill.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
          </button>
        ) : (
          <>
            <button type="button" onClick={drill.hint}>
              {strings.common.hint} (H)
            </button>
            <button type="button" onClick={drill.next}>
              {strings.common.next} (Enter)
            </button>
            <button type="button" onClick={drill.stop}>
              {strings.common.stop} (Esc)
            </button>
          </>
        )}
      </section>

      <HeldNotesLine />
      <TouchQualityRaw touch={drill.touch} />

      {drill.history.length > 0 && (
        <ol>
          {drill.history.map((h, i) => (
            <li key={`${h.promptId}-${i}`}>
              {h.ok ? strings.feedback.correctIcon : strings.feedback.wrongIcon} {h.display}{' '}
              {h.inversion > 0 ? strings.theory.inversions[h.inversion] : ''}
              {h.reactionMs !== null && ` · ${t(strings.common.milliseconds, { n: h.reactionMs })}`}
            </li>
          ))}
        </ol>
      )}
      {drill.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
    </section>
  );
}
