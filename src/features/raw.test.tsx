import { act, fireEvent, render, screen } from '@testing-library/react';
import { db } from '@/db/db';
import { midiBus } from '@/io';
import { ChordDrillRaw } from './chordDrill/ChordDrillRaw';
import { EarDegreeRaw } from './earDegree/EarDegreeRaw';

vi.mock('@/io/audio', () => {
  const done = Promise.resolve();
  return {
    ensureAudio: vi.fn(() => Promise.resolve()),
    loadPiano: vi.fn(),
    playNote: vi.fn(),
    playChord: vi.fn(),
    playSequence: vi.fn(),
    playCadence: vi.fn(() => ({ done, stop: vi.fn(), started: Promise.resolve(0) })),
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

describe('ChordDrillRaw', () => {
  it('Enter starts, MIDI chord is graded, Esc stops and saves', async () => {
    const { container } = render(<ChordDrillRaw />);
    expect(container.querySelector('main')).toBeNull(); // BUG-008: App owns <main>
    key('Enter');
    const prompt = screen.getByTestId('drill-prompt').textContent ?? '';
    expect(prompt.length).toBeGreaterThan(0);

    key('KeyH'); // hint
    expect(screen.getByText(/Các nốt/)).toBeTruthy();
    expect(screen.getByTestId('drill-feedback').textContent).toMatch(/chờ/);
    // a wrong chord (cluster) → wrong feedback after the capture window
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
      vi.advanceTimersByTime(200);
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
    expect(screen.getByTestId('drill-feedback').textContent).toMatch(/Sai/);
    key('Escape');
    expect(screen.getByText(/Xong phiên tập/)).toBeTruthy();
    await vi.waitFor(async () => {
      expect(await db.attempts.count()).toBe(1);
      // stopped after a wrong try → the question counts as wrong (per-question scoring)
      expect((await db.sessions.toArray())[0]?.stats).toMatchObject({
        wrong: 1,
        total: 1,
        tries: 1,
      });
    });
  });
});

describe('EarDegreeRaw', () => {
  it('Enter starts, digits answer, Esc stops', async () => {
    const { container } = render(<EarDegreeRaw />);
    expect(container.querySelector('main')).toBeNull();
    key('Enter');
    expect(screen.getByTestId('ear-status').textContent).toMatch(/I–IV–V–I/);
    // cadence resolves immediately in the mock; target follows after the gap
    await vi.waitFor(() => expect(screen.getByTestId('ear-status').textContent).toMatch(/bậc mấy/));
    key('Digit3');
    expect(screen.getByTestId('ear-feedback').textContent).toMatch(/Đáp án: bậc/);
    key('Escape');
    expect(screen.getByText(/Xong phiên tập/)).toBeTruthy();
    await vi.waitFor(async () => expect(await db.attempts.count()).toBe(1));
  });
});
