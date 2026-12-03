import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lessonBook, lessonCellsPerBar, lessonEvents, lessonForWeek } from '@/content';
import { LessonScore } from './LessonScore';
import { decompose, inferBarKey, layoutHand, lessonMeter, spellPc } from './lessonScoreLayout';

const byId = (id: string) => {
  const lesson = lessonBook.find((l) => l.id === id);
  if (!lesson) throw new Error(id);
  return lesson;
};

describe('lesson book scores', () => {
  it('draws whole bars only (2 per system on wide screens) with correct bar numbers', () => {
    for (const lesson of lessonBook) {
      const cpb = lessonCellsPerBar(lesson);
      expect(lesson.right.length).toBe(lesson.left.length);
      expect(lesson.right.length % cpb).toBe(0);
      const bars = lesson.right.length / cpb;
      const view = render(<LessonScore lesson={lesson} />);
      const systems = screen.getAllByRole('img', { name: /Bản nhạc hai tay/ });
      expect(systems).toHaveLength(Math.ceil(bars / 2));
      expect(systems[0]?.getAttribute('aria-label')).toBe('Bản nhạc hai tay, ô 1 đến 2');
      expect(systems[systems.length - 1]?.getAttribute('aria-label')).toBe(
        `Bản nhạc hai tay, ô ${bars % 2 === 0 ? bars - 1 : bars} đến ${bars}`,
      );
      view.unmount();
    }
    expect(lessonForWeek(9).id).toBe('evening');
  });

  it('chunks of each hand add up to every bar exactly', () => {
    for (const lesson of lessonBook) {
      const m = lessonMeter(lesson);
      for (const hand of ['right', 'left'] as const) {
        const perBar = new Map<number, number>();
        for (const c of layoutHand(lesson, hand)) {
          perBar.set(c.bar, (perBar.get(c.bar) ?? 0) + c.cells);
        }
        for (const total of perBar.values()) expect(total).toBe(m.cellsPerBar);
      }
    }
  });

  it('writes beats legibly: dotted quarter on the beat, eighth tied to quarter off the beat', () => {
    const m = lessonMeter(byId('lantern'));
    expect(decompose(0, 3, m)).toMatchObject([{ value: 'quarter', dotted: true }]);
    expect(decompose(1, 3, m).map((d) => [d.value, d.cells])).toEqual([
      ['eighth', 1],
      ['quarter', 2],
    ]);
    expect(decompose(0, 8, m)).toMatchObject([{ value: 'whole', dotted: false }]);
    const compound = lessonMeter(byId('slowrock-d'));
    expect(compound.cellsPerBar).toBe(12);
    expect(decompose(0, 12, compound)).toMatchObject([{ value: 'whole', dotted: true }]);
    expect(decompose(3, 9, compound).map((d) => [d.value, d.dotted])).toEqual([
      ['half', true],
      ['quarter', true],
    ]);
  });

  it('ties syncopated chords across the barline and beams eighths', () => {
    const right = layoutHand(byId('pop-syncopation-f'), 'right');
    const anticipation = right.find((c) => c.bar === 0 && c.offset === 7);
    expect(anticipation).toMatchObject({ value: 'eighth', tieToNext: true, rest: false });
    expect(right.find((c) => c.bar === 1 && c.offset === 0)).toMatchObject({
      tieFromPrev: true,
      value: 'quarter',
    });
    const left = layoutHand(byId('ballad-g-em'), 'left');
    expect(left.slice(0, 4).every((c) => c.beam === 0)).toBe(true);
  });

  it('spells accidentals from the key signature', () => {
    expect(
      spellPc(1, inferBarKey(new Set([2, 4, 5, 7, 9, 10, 1]), 0), new Set([2, 4, 5, 7, 9, 10, 1])),
    ).toEqual({
      letter: 0,
      alter: 1,
    }); // C♯ trong Rê thứ hòa âm
    expect(spellPc(8, inferBarKey(new Set([5, 8, 0, 7]), 0), new Set([5, 8, 0, 7]))).toEqual({
      letter: 5,
      alter: -1,
    }); // A♭ trong Fm
    const river = layoutHand(byId('river'), 'right');
    // Mi giáng trưởng: nốt giáng đã nằm trong hóa biểu → không ghi dấu hóa.
    expect(river.every((c) => c.notes.every((n) => n.accidental === null))).toBe(true);
    const minor = layoutHand(byId('harmonic-minor'), 'right');
    const gSharp = minor.find((c) => c.notes.some((n) => n.midi === 80));
    expect(gSharp?.notes.find((n) => n.midi === 80)?.accidental).toBe(1);
  });

  it('gives every sounding event its full length for playback', () => {
    const slow = byId('slowrock-d');
    const lastChord = lessonEvents(slow, 'right').at(-1);
    expect(lastChord).toMatchObject({ cells: 12 });
  });
});
