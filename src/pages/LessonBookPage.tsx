import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  lessonBook,
  lessonEvents,
  lessonForWeek,
  lessonSubdivision,
  strings,
  t,
  type BookLesson,
  type LessonHand,
} from '@/content';
import { ensureAudio, playChord } from '@/io';
import { Button, Card, Select } from '@/ui';
import { LessonScore } from './LessonScore';
import './lessonBookPrint.css';

const options = lessonBook.map((lesson) => ({
  value: lesson.id,
  label: t(strings.lessons.optionLabel, { week: lesson.week, title: lesson.title }),
}));

const S = strings.lessons;

interface LessonPlayback {
  stop(): void;
  done: Promise<void>;
}

/**
 * Phát bản mẫu theo trường độ thật: mỗi nốt/hợp âm ngân đủ số ô (gộp `~`),
 * 1 ô = 1/subdivision phách (12/8: phách = đen chấm dôi → ô = móc đơn).
 */
function playLesson(
  context: AudioContext,
  lesson: BookLesson,
  hand: LessonHand,
  bpm: number,
): LessonPlayback {
  const sub = lessonSubdivision(lesson);
  const cellSec = 60 / Math.max(1, bpm) / sub;
  const start = context.currentTime + 0.08;
  const release = Math.min(0.08, cellSec * 0.15);
  const stoppers = lessonEvents(lesson, hand).map((event) => {
    const onBeat = event.start % sub === 0;
    const velocity = (onBeat ? 84 : 72) - (event.hand === 'left' ? 8 : 0);
    return playChord([...event.notes], Math.max(cellSec * 0.5, event.cells * cellSec - release), {
      time: start + event.start * cellSec,
      velocity,
    });
  });
  const totalMs = (start - context.currentTime + lesson.right.length * cellSec) * 1000 + 150;
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => (finish = resolve));
  const timer = setTimeout(finish, totalMs);
  return {
    stop() {
      clearTimeout(timer);
      for (const stop of stoppers) stop();
      finish();
    },
    done,
  };
}

export function LessonBookPage() {
  const [params, setParams] = useSearchParams();
  const lesson =
    lessonBook.find((item) => item.id === params.get('lesson')) ??
    lessonForWeek(Number(params.get('week')));
  return (
    <LessonChapter
      key={lesson.id}
      lesson={lesson}
      onChoose={(id) => {
        const next = new URLSearchParams(params);
        next.set('lesson', id);
        setParams(next);
      }}
    />
  );
}

function LessonChapter({
  lesson,
  onChoose,
}: {
  lesson: BookLesson;
  onChoose: (id: string) => void;
}) {
  const [hand, setHand] = useState<LessonHand>('both');
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const player = useRef<LessonPlayback | null>(null);
  const version = useRef(0);
  const bpm = slow ? Math.round(lesson.bpm * 0.75) : lesson.bpm;

  useEffect(
    () => () => {
      version.current += 1;
      player.current?.stop();
    },
    [],
  );

  async function play() {
    const token = ++version.current;
    if (playing) {
      player.current?.stop();
      player.current = null;
      setPlaying(false);
      return;
    }
    setPlaying(true);
    setError(false);
    try {
      const context = await ensureAudio();
      if (token !== version.current) return;
      if (context.state !== 'running') throw new Error('Audio suspended');
      const handle = playLesson(context, lesson, hand, bpm);
      player.current = handle;
      await handle.done;
      if (token === version.current) {
        player.current = null;
        setPlaying(false);
      }
    } catch {
      if (token === version.current) {
        setPlaying(false);
        setError(true);
      }
    }
  }

  return (
    <section className="lesson-print mx-auto flex max-w-4xl flex-col gap-5">
      <header className="space-y-2">
        <h1 className="font-display text-heading font-bold">{S.title}</h1>
        <p className="text-fg-muted">{S.intro}</p>
      </header>
      <div className="print:hidden">
        <Select label={S.chooseLesson} options={options} value={lesson.id} onChange={onChoose} />
      </div>
      <Card className="space-y-4">
        <header className="space-y-1">
          <h2 className="font-display text-2xl font-bold">{lesson.title}</h2>
          <p className="text-sm text-fg-muted">
            {t(S.meta, {
              week: lesson.week,
              key: lesson.keyLabel,
              time: lesson.timeSignature,
              beat: lesson.timeSignature === '12/8' ? S.beatDottedQuarter : S.beatQuarter,
              bpm: lesson.bpm,
            })}
          </p>
        </header>
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto] print:hidden">
          <Select
            label={S.listenLabel}
            value={hand}
            onChange={setHand}
            disabled={playing}
            options={[
              { value: 'both', label: S.handBoth },
              { value: 'right', label: S.handRight },
              { value: 'left', label: S.handLeft },
            ]}
          />
          <Button
            variant="secondary"
            disabled={playing}
            aria-pressed={slow}
            onClick={() => setSlow(!slow)}
          >
            {slow ? t(S.slowActive, { bpm }) : S.slow}
          </Button>
          <Button onClick={() => void play()}>{playing ? S.stop : S.play}</Button>
        </div>
        {error && (
          <p role="alert" className="text-wrong-text">
            {S.audioError}
          </p>
        )}
        <p className="text-sm text-fg-muted">
          {S.subdivision[lessonSubdivision(lesson)]} · {S.countHint[lessonSubdivision(lesson)]}{' '}
          {S.scoreHint}
        </p>
        <div className="-mx-4 sm:mx-0 print:mx-0">
          <LessonScore lesson={lesson} />
        </div>
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
          {S.print}
        </Button>
      </Card>
      <Card className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold">{S.theory}</h3>
          <p className="mt-1">{lesson.theory}</p>
        </div>
        <div>
          <h3 className="text-lg font-semibold">{S.steps}</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {lesson.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="text-lg font-semibold">{S.check}</h3>
          <p className="mt-1">{lesson.check}</p>
        </div>
      </Card>
    </section>
  );
}
