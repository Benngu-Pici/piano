import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KEY_NAMES, melodyLevels, strings, t } from '@/content';
import {
  MELODY_RANGE,
  melodyToDegreeLabels,
  type MelodyLevelId,
  type RhythmLevelId,
} from '@/engine';
import { useMelodyEcho } from '@/features/melodyEcho/useMelodyEcho';
import {
  MELODY_PRACTICE_COUNT,
  useMelodyRecommendation,
} from '@/features/melodyEcho/useMelodyRecommendation';
import {
  checkpointLaunch,
  launchedBlock,
  melodyEchoOptionsFromBlock,
} from '@/features/practice/plan';
import { midiToLabel } from '@/io';
import { useSettings } from '@/store/settings';
import { Badge, Button, Card, PianoKeyboard, Select } from '@/ui';
import { MelodyNoteResults } from './MelodyNoteResults';
import { TODO_PAGE_STRINGS } from './pageUtils';
import { InputSourceSelect } from './InputSourceSelect';
import { useTouchPiano } from './useTouchPiano';

const copy = strings.melody;
const keyboardRange = { low: MELODY_RANGE[0], high: MELODY_RANGE[1] };
const RHYTHM_IDS: readonly RhythmLevelId[] = ['r1', 'r2', 'r3', 'r4', 'r5'];
type RhythmChoice = RhythmLevelId | 'none';
const RHYTHM_OPTIONS: readonly { value: RhythmChoice; label: string }[] = [
  { value: 'none', label: strings.rhythm.pitchOnly },
  ...RHYTHM_IDS.map((id) => ({
    value: id,
    label: `${id.toUpperCase()} · ${strings.rhythm.levels[id]}`,
  })),
];

export function MelodyEchoPage() {
  const [params] = useSearchParams();
  const checkpoint = checkpointLaunch(params, 'melody');
  const planBlock = launchedBlock(params, 'melodyEcho')?.config;
  const plan = useMemo(
    () => (planBlock ? melodyEchoOptionsFromBlock(planBlock) : null),
    [planBlock],
  );
  const [rhythmChoice, setRhythmChoice] = useState<RhythmChoice>('none');
  const recommendation = useMelodyRecommendation();
  const [levelOverride, setLevelOverride] = useState<MelodyLevelId | null>(null);
  const level = levelOverride ?? recommendation.level;
  const [key, setKey] = useState<(typeof KEY_NAMES)[number] | 'random'>('random');
  const source = useSettings((s) => s.inputSource);
  const levels = checkpoint ? ['m2' as const] : (plan?.levels ?? [level]);
  const keys = key === 'random' ? plan?.keys : [key];
  const count = checkpoint?.count ?? (plan ? undefined : MELODY_PRACTICE_COUNT);
  const rhythm = checkpoint
    ? undefined
    : (plan?.rhythm ?? (rhythmChoice === 'none' ? undefined : [rhythmChoice]));
  const exercise = useMelodyEcho({
    levels,
    keys,
    count,
    checkpointWeek: checkpoint?.week.index,
    adaptive: Boolean(plan),
    rhythm,
  });
  const { round, phase, score } = exercise;
  const isAnswer = phase === 'answer';
  const touch = useTouchPiano(isAnswer && source === 'touch');
  const isReview = phase === 'review';
  const finished = score.total === count;
  const degreeLabels = useMemo(
    () => (round ? melodyToDegreeLabels(round.melody.degrees) : []),
    [round],
  );
  const roundCorrect = round?.correct ?? round?.grade?.correct ?? false;

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <header>
        <h1 className="font-display text-heading font-bold">{copy.title}</h1>
        <p className="mt-2 text-fg-muted">{copy.subtitle}</p>
      </header>
      <Card className="grid gap-4 sm:grid-cols-2">
        <InputSourceSelect />
        {!checkpoint && !plan && (
          <Select
            label={copy.level}
            value={round?.level ?? level}
            disabled={phase !== 'idle'}
            onChange={setLevelOverride}
            options={melodyLevels.map((item) => ({ value: item.id, label: item.name }))}
          />
        )}
        {!checkpoint && !plan && (
          <Select
            label={strings.rhythm.rhythmLevelsLabel}
            value={rhythmChoice}
            disabled={phase !== 'idle'}
            onChange={setRhythmChoice}
            options={RHYTHM_OPTIONS}
          />
        )}
        {!checkpoint && (
          <Select
            label="Tone"
            value={key}
            disabled={phase !== 'idle'}
            onChange={setKey}
            options={[
              { value: 'random' as const, label: 'Ngẫu nhiên' },
              ...KEY_NAMES.map((value) => ({ value, label: value })),
            ]}
          />
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold" aria-live="polite">
            {phase === 'listening'
              ? copy.listen
              : isAnswer
                ? copy.yourTurn
                : isReview
                  ? roundCorrect
                    ? copy.correct
                    : TODO_PAGE_STRINGS.melodyRoundResult
                  : copy.sing}
          </h2>
          <p className="font-mono text-sm text-fg-muted">
            {score.correct}/{score.total}
            {count && ` · ${count} câu`}
          </p>
        </div>
        {exercise.error && (
          <p role="alert" className="text-wrong-text">
            {exercise.error === 'audio'
              ? strings.errors.audioUnsupported
              : 'Chưa lưu được kết quả trên thiết bị.'}
          </p>
        )}
        {round && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p aria-live="polite" className="text-fg-muted">
                {t(copy.noteProgress, {
                  current: round.notes.length,
                  total: round.melody.midi.length,
                })}
              </p>
              <Badge variant="neutral" size="sm">
                {t(copy.levelOf, { level: round.level })}
              </Badge>
              {round.rhythm && (
                <Badge variant="primary" size="sm">
                  {`${strings.rhythm.melodyRhythm} · ${strings.rhythm.levels[round.rhythm]}`}
                </Badge>
              )}
            </div>
            {round.rhythm && !isReview && (
              <p className="text-ui-sm text-fg-muted">{strings.rhythm.clapFirst}</p>
            )}
            <PianoKeyboard
              range={keyboardRange}
              showNoteNames
              correctNotes={isReview && roundCorrect ? round.notes : undefined}
              {...touch}
            />
            {round.grade && (
              <div className="space-y-2 text-sm" aria-live="polite">
                <MelodyNoteResults round={round} degreeLabels={degreeLabels} />
                <p>
                  {t(copy.accuracy, {
                    correct: round.grade.perNote.filter((note) => note === 'ok').length,
                    total: round.grade.perNote.length,
                  })}
                </p>
                <p>
                  {t(copy.answer, {
                    degrees: degreeLabels.join(' – '),
                  })}
                </p>
                <p>
                  {t(copy.answerNotes, {
                    notes: round.melody.midi.map((note) => midiToLabel(note)).join(' – '),
                  })}
                </p>
              </div>
            )}
            {isAnswer && source === 'keyboard' && (
              <p className="text-sm text-fg-muted">Phím A–K để đàn, Z/X để đổi quãng tám.</p>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {phase === 'idle' && !finished && (
            <Button onClick={exercise.next}>{strings.today.start}</Button>
          )}
          {isAnswer && (
            <>
              <Button disabled={round?.notes.length === 0} onClick={() => exercise.submit()}>
                Chấm câu
              </Button>
              <Button variant="secondary" onClick={() => exercise.replay()}>
                {copy.replay}
              </Button>
              <Button variant="secondary" onClick={() => exercise.replay(true)}>
                {copy.replaySlow}
              </Button>
              <Button variant="ghost" disabled={!round?.notes.length} onClick={exercise.undo}>
                Xóa nốt cuối
              </Button>
              <Button variant="ghost" onClick={() => exercise.submit(true)}>
                {copy.skip}
              </Button>
            </>
          )}
          {isReview && !finished && <Button onClick={exercise.next}>{copy.next}</Button>}
          {isReview && finished && !checkpoint && (
            <Button
              onClick={() => {
                setLevelOverride(null);
                exercise.stop();
              }}
            >
              Buổi mới
            </Button>
          )}
          {phase !== 'idle' && !finished && (
            <Button variant="ghost" onClick={exercise.stop}>
              {strings.today.finish}
            </Button>
          )}
        </div>
        {finished && !checkpoint && recommendation.decision !== 'stay' && (
          <p className="text-sm text-primary-text" role="status">
            {t(recommendation.decision === 'up' ? copy.levelUp : copy.levelDown, {
              level: recommendation.level.slice(1),
            })}
          </p>
        )}
      </Card>
    </section>
  );
}
