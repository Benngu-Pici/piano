import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { lessonBook, lessonForWeek, lessonSequence, type LessonHand } from '@/content/lessonBook';
import { ensureAudio, playSequence, type SequenceHandle } from '@/io';
import { Button, Card, Select } from '@/ui';
import { LessonScore } from './LessonScore';
import './lessonBookPrint.css';

const options = lessonBook.map((lesson) => ({
  value: lesson.id,
  label: `Tuần ${lesson.week} · ${lesson.title}`,
}));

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
  lesson: (typeof lessonBook)[number];
  onChoose: (id: string) => void;
}) {
  const [hand, setHand] = useState<LessonHand>('both');
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const player = useRef<SequenceHandle | null>(null);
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
      const handle = playSequence(lessonSequence(lesson, hand), bpm, 1, { legato: 0.82 });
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
        <h1 className="font-display text-heading font-bold">Giáo trình piano</h1>
        <p className="text-fg-muted">
          Luyện ngón, đọc nhạc và phối hợp hai tay qua sáu bài thực hành.
        </p>
      </header>
      <div className="print:hidden">
        <Select
          label="Chọn bài trong sách"
          options={options}
          value={lesson.id}
          onChange={onChoose}
        />
      </div>
      <Card className="space-y-4">
        <header className="space-y-1">
          <h2 className="font-display text-2xl font-bold">{lesson.title}</h2>
          <p className="text-sm text-fg-muted">
            Tuần {lesson.week} · Đô trưởng · 4/4 · ♩ = {lesson.bpm}
          </p>
        </header>
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto] print:hidden">
          <Select
            label="Nghe mẫu"
            value={hand}
            onChange={setHand}
            disabled={playing}
            options={[
              { value: 'both', label: 'Hai tay' },
              { value: 'right', label: 'Tay phải' },
              { value: 'left', label: 'Tay trái' },
            ]}
          />
          <Button
            variant="secondary"
            disabled={playing}
            aria-pressed={slow}
            onClick={() => setSlow(!slow)}
          >
            {slow ? `Chậm · ${bpm} BPM` : 'Tập chậm'}
          </Button>
          <Button onClick={() => void play()}>{playing ? 'Dừng phát' : 'Phát bản mẫu'}</Button>
        </div>
        {error && (
          <p role="alert" className="text-wrong-text">
            Chưa phát được âm thanh. Hãy bấm Phát bản mẫu để thử lại.
          </p>
        )}
        <p className="text-sm text-fg-muted">
          Khuông trên cho tay phải, khuông dưới cho tay trái. Các số trên hoặc dưới nốt là số ngón.
        </p>
        <LessonScore lesson={lesson} />
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
          In bài / lưu PDF
        </Button>
      </Card>
      <Card className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold">Nhạc lý trong bài</h3>
          <p className="mt-1">{lesson.theory}</p>
        </div>
        <div>
          <h3 className="text-lg font-semibold">Cách tập</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {lesson.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="text-lg font-semibold">Tự kiểm tra</h3>
          <p className="mt-1">{lesson.check}</p>
        </div>
      </Card>
    </section>
  );
}
