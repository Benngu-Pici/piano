import { generateMelody, melodyToDegreeLabels } from '@/engine';
import { gradeRound, melodySchedule, mergeVerdicts, RHYTHM_BPM } from './rhythmRound';

const seeded = (seed: number) => {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
};

describe('melody echo rhythm rounds (T-125)', () => {
  const melody = generateMelody('m2', 'C', seeded(7), { rhythm: 'r3' });
  const beatMs = 60000 / RHYTHM_BPM;

  it('schedules real note lengths; even playback without durations', () => {
    expect(melody.durations).toBeDefined();
    const s = melodySchedule(melody, RHYTHM_BPM);
    expect(s.notes).toHaveLength(melody.midi.length);
    expect(s.totalSec).toBeCloseTo(8 * (60 / RHYTHM_BPM)); // two 4/4 bars
    s.notes.forEach((n, i) => {
      expect(n.startSec).toBeCloseTo((melody.onsets?.[i] ?? 0) * (60 / RHYTHM_BPM));
      expect(n.durationSec).toBeCloseTo((melody.durations?.[i] ?? 0) * (60 / RHYTHM_BPM) * 0.92);
    });
    const even = melodySchedule({ midi: [60, 62, 64] }, 120);
    expect(even.notes.map((n) => n.startSec)).toEqual([0, 0.5, 1]);
  });

  it('grades pitch + timing: on time is correct, a late note is flagged', () => {
    const onsets = melody.onsets ?? [];
    const onTime = onsets.map((b) => 5000 + b * beatMs);
    const ok = gradeRound(melody, melody.midi, onTime, RHYTHM_BPM);
    expect(ok.correct).toBe(true);
    expect(ok.timing?.every((v) => v === 'ok')).toBe(true);
    expect(ok.perNote.every((v) => v === 'ok')).toBe(true);

    const last = onTime.length - 1;
    const late = onTime.map((t, i) => (i === last ? t + 0.45 * beatMs : t));
    const g = gradeRound(melody, melody.midi, late, RHYTHM_BPM);
    expect(g.grade.correct).toBe(true); // pitch fine
    expect(g.correct).toBe(false);
    expect(g.perNote[last]).toBe('late');
    expect(g.timing?.[last]).toBe('late');
  });

  it('pitch-only rounds behave as before', () => {
    const plain = generateMelody('m1', 'G', seeded(3));
    const g = gradeRound(plain, plain.midi, [], 135);
    expect(g.rhythmGrade).toBeNull();
    expect(g.correct).toBe(true);
    expect(gradeRound(plain, [], [], 135).correct).toBe(false);
  });

  it('merges verdicts around extra notes', () => {
    expect(mergeVerdicts(['ok', 'extra', 'ok', 'wrong'], ['early', 'ok', 'late'])).toEqual([
      'early',
      'extra',
      'ok',
      'wrong',
    ]);
  });

  it('m6h (harmonic minor) generates and grades with rhythm', () => {
    const m = generateMelody('m6h', 'A', seeded(11), { rhythm: 'r2' });
    expect(m.key.mode).toBe('minor');
    expect(melodyToDegreeLabels(m.degrees).length).toBe(m.midi.length);
    const times = (m.onsets ?? []).map((b) => 1000 + b * beatMs);
    expect(gradeRound(m, m.midi, times, RHYTHM_BPM).correct).toBe(true);
  });
});
