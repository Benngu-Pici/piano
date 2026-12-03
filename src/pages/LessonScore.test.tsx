import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lessonBook, lessonForWeek, lessonSequence } from '@/content/lessonBook';
import { LessonScore } from './LessonScore';

describe('lesson book scores', () => {
  it('keeps both hands aligned in complete bars and prints both hands per system', () => {
    for (const lesson of lessonBook) {
      expect(lesson.right.length).toBe(lesson.left.length);
      expect(lesson.right.length % 8).toBe(0);
      const view = render(<LessonScore lesson={lesson} />);
      expect(screen.getAllByRole('img', { name: /Bản nhạc hai tay/ })).toHaveLength(
        lesson.right.length / 8,
      );
      view.unmount();
    }
    expect(lessonForWeek(9).id).toBe('evening');
  });

  it('plays the selected hand, leaving rests silent and keeping chords simultaneous', () => {
    const lesson = lessonForWeek(6);
    expect(lessonSequence(lesson, 'left').slice(0, 4)).toEqual([
      [48],
      [48, 52, 55],
      [],
      [48, 52, 55],
    ]);
    expect(lessonSequence(lesson, 'right')[1]).toEqual([64]);
    expect(lessonSequence(lesson, 'both')[1]).toEqual([64, 48, 52, 55]);
  });
});
