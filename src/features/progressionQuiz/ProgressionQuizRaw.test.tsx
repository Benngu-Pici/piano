import { act, fireEvent, render, screen } from '@testing-library/react';
import { strings } from '@/content';
import { db } from '@/db/db';
import { midiBus } from '@/io';
import { ProgressionQuizRaw } from './ProgressionQuizRaw';

vi.mock('@/io/audio', () => {
  const handle = () => ({
    done: new Promise<void>(() => {}),
    stop: vi.fn(),
    started: Promise.resolve(0),
  });
  return {
    ensureAudio: vi.fn(() => Promise.resolve()),
    loadPiano: vi.fn(),
    playNote: vi.fn(),
    playChord: vi.fn(),
    playSequence: vi.fn(handle),
    playCadence: vi.fn(handle),
    stopAll: vi.fn(),
    setVolume: vi.fn(),
    getVolume: vi.fn(() => 0.8),
    getAudioStatus: vi.fn(() => 'idle'),
    onAudioStatus: vi.fn(() => () => {}),
    getAudioContext: vi.fn(),
    getMasterOutput: vi.fn(),
  };
});

const key = (code: string) => fireEvent.keyDown(window, { code });

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('ProgressionQuizRaw', () => {
  it('choice: Enter starts, 1 answers, reveal shows the key, Esc stops and saves', async () => {
    const { container } = render(<ProgressionQuizRaw />);
    expect(container.querySelector('main')).toBeNull(); // BUG-008
    key('Enter');
    expect(screen.getByTestId('quiz-status').textContent).toContain(strings.quiz.playing);
    expect(screen.getAllByRole('button', { name: /^\d\. / })).toHaveLength(4);
    key('Digit1');
    expect(screen.getByTestId('quiz-feedback').textContent).toMatch(/Đúng|Sai/);
    expect(screen.getByTestId('quiz-reveal').textContent).toMatch(/Ở tone .+: /);
    key('Escape');
    expect(screen.getByText(strings.common.sessionDone)).toBeTruthy();
    await vi.waitFor(async () => {
      expect(await db.attempts.count()).toBe(1);
      expect((await db.sessions.toArray())[0]?.stats).toMatchObject({ total: 1 });
    });
  });

  it('play: a wrong MIDI chord is counted, the question stays', () => {
    render(<ProgressionQuizRaw />);
    fireEvent.click(screen.getByLabelText(strings.quiz.answerModes.play));
    key('Enter');
    expect(screen.getByTestId('quiz-play-progress').textContent).toMatch(/Hợp âm 1\/\d/);
    vi.useFakeTimers();
    act(() => {
      for (const n of [61, 62, 63])
        midiBus.emit({
          type: 'noteon',
          note: n,
          velocity: 80,
          time: performance.now(),
          source: 'midi',
        });
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    act(() => {
      for (const n of [61, 62, 63])
        midiBus.emit({
          type: 'noteoff',
          note: n,
          velocity: 0,
          time: performance.now(),
          source: 'midi',
        });
    });
    vi.useRealTimers();
    expect(screen.getByTestId('quiz-last-try').textContent).toContain(strings.feedback.wrong);
    expect(screen.getByTestId('quiz-play-progress').textContent).toMatch(/Hợp âm 1\/\d/);
    key('Escape');
  });
});
