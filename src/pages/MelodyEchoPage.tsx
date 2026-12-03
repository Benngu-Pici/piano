import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KEY_NAMES, melodyLevels, strings, t } from '@/content';
import { MELODY_RANGE, melodyToDegreeLabels, type MelodyLevelId } from '@/engine';
import { useMelodyEcho } from '@/features/melodyEcho/useMelodyEcho';
import {
  MELODY_PRACTICE_COUNT,
  useMelodyRecommendation,
} from '@/features/melodyEcho/useMelodyRecommendation';
import { checkpointLaunch, launchedBlock } from '@/features/practice/plan';
import { midiToLabel } from '@/io';
import { useSettings } from '@/store/settings';
import { Button, Card, PianoKeyboard, Select } from '@/ui';
import { InputSourceSelect } from './InputSourceSelect';
import { useTouchPiano } from './useTouchPiano';

const copy = strings.melody;
const keyboardRange = { low: MELODY_RANGE[0], high: MELODY_RANGE[1] };

export function MelodyEchoPage() {
  const [params] = useSearchParams();
  const checkpoint = checkpointLaunch(params, 'melody');
  const plan = launchedBlock(params, 'melodyEcho')?.config;
  const recommendation = useMelodyRecommendation();
  const [levelOverride, setLevelOverride] = useState<MelodyLevelId | null>(null);
  const level = levelOverride ?? recommendation.level;
  const [key, setKey] = useState<(typeof KEY_NAMES)[number] | 'random'>('random');
  const source = useSettings((s) => s.inputSource);
  const levels = checkpoint ? ['m2' as const] : (plan?.levels ?? [level]);
  const keys = key === 'random' ? plan?.keys : [key];
  const count = checkpoint?.count ?? (plan ? undefined : MELODY_PRACTICE_COUNT);
  const exercise = useMelodyEcho({
    levels,
    keys,
    count,
    checkpointWeek: checkpoint?.week.index,
    adaptive: Boolean(plan),
  });
  const { round, phase, score } = exercise;
  const isAnswer = phase === 'answer';
  const touch = useTouchPiano(isAnswer && source === 'touch');
  const isReview = phase === 'review';
  const finished = score.total === count;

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
                  ? round?.grade?.correct
                    ? copy.correct
                    : 'Kết quả câu vừa đàn'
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
            <p aria-live="polite" className="text-fg-muted">
              {t(copy.noteProgress, {
                current: round.notes.length,
                total: round.melody.midi.length,
              })}
            </p>
            <PianoKeyboard
              range={keyboardRange}
              showNoteNames
              correctNotes={isReview && round.grade?.correct ? round.notes : undefined}
              {...touch}
            />
            {round.grade && (
              <div className="space-y-2 text-sm" aria-live="polite">
                <p>
                  {t(copy.accuracy, {
                    correct: round.grade.perNote.filter((note) => note === 'ok').length,
                    total: round.grade.perNote.length,
                  })}
                </p>
                <p>
                  {t(copy.answer, {
                    degrees: melodyToDegreeLabels(round.melody.degrees).join(' – '),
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
