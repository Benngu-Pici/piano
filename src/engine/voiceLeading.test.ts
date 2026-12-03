import { chordPitchClasses } from './chords';
import { mod12 } from './notes';
import {
  commonTones,
  EXTRA_NOTE_PENALTY,
  gradeVoiceLeading,
  heldNotes,
  optimalNextVoicing,
  RIGHT_HAND_RANGE,
  rightHandFloor,
  rightHandPitchClasses,
  rightHandRangeAfter,
  splitHands,
  voiceLeadingCost,
} from './voiceLeading';
import * as engine from './index';

describe('voiceLeadingCost', () => {
  it('pairs voices optimally', () => {
    expect(voiceLeadingCost([60, 64, 67], [59, 62, 67])).toBe(3); // C → G/B: 1 + 2 + 0
    expect(voiceLeadingCost([60, 64, 67], [60, 65, 69])).toBe(3); // C → F/C
    expect(voiceLeadingCost([60, 64, 67], [60, 64, 67])).toBe(0);
    expect(voiceLeadingCost([67, 60, 64], [64, 67, 60, 60])).toBe(0); // order / duplicates
    expect(voiceLeadingCost([60, 64, 67], [72, 76, 79])).toBe(36);
  });

  it('charges extra / missing voices', () => {
    // C → C7 adding Bb: Bb nearest G = 3, plus penalty.
    expect(voiceLeadingCost([60, 64, 67], [60, 64, 67, 70])).toBe(3 + EXTRA_NOTE_PENALTY);
    expect(voiceLeadingCost([60, 64, 67, 70], [60, 64, 67])).toBe(3 + EXTRA_NOTE_PENALTY);
    expect(voiceLeadingCost([], [60, 64])).toBe(2 * EXTRA_NOTE_PENALTY);
    expect(voiceLeadingCost([], [])).toBe(0);
  });

  it('agrees with brute force on random voicings', () => {
    let seed = 1;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const perms = (xs: number[]): number[][] =>
      xs.length <= 1
        ? [xs]
        : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
    for (let k = 0; k < 200; k++) {
      const n = 3;
      const a = [...new Set(Array.from({ length: n }, () => 55 + Math.floor(rnd() * 25)))];
      const b = [...new Set(Array.from({ length: n }, () => 55 + Math.floor(rnd() * 25)))];
      if (a.length !== b.length) continue;
      const brute = Math.min(
        ...perms(b).map((p) => p.reduce((s, x, i) => s + Math.abs(x - (a[i] ?? 0)), 0)),
      );
      expect(voiceLeadingCost(a, b)).toBe(brute);
    }
  });
});

describe('commonTones / heldNotes', () => {
  it('finds shared pitch classes and held keys', () => {
    expect(commonTones([60, 64, 67], [57, 60, 64])).toEqual([0, 4]);
    expect(commonTones([60, 64, 67], [62, 65, 69])).toEqual([]);
    expect(commonTones([48, 64], [72])).toEqual([0]);
    expect(heldNotes([60, 64, 67], [60, 65, 69])).toEqual([60]);
    expect(heldNotes([60, 64, 67], [72, 76])).toEqual([]);
  });
});

describe('rightHandPitchClasses', () => {
  it('drops slash bass and thins big chords', () => {
    expect(rightHandPitchClasses('C/E').sort()).toEqual([0, 4, 7]);
    expect(rightHandPitchClasses('Am/G').sort((a, b) => a - b)).toEqual([0, 4, 9]);
    expect(rightHandPitchClasses('G7')).toHaveLength(4);
    expect(rightHandPitchClasses('Cmaj9').map(mod12)).toEqual([0, 4, 11, 2]);
    expect(rightHandPitchClasses('C13')).toHaveLength(4);
    expect(() => rightHandPitchClasses('Q')).toThrow();
  });
});

describe('optimalNextVoicing', () => {
  it('keeps common tones and moves by step (I–V–vi–IV)', () => {
    const c = [64, 67, 72]; // C/E shape E4 G4 C5
    const g = optimalNextVoicing(c, 'G');
    expect(g).toEqual([62, 67, 71]); // E→D, G held, C→B
    expect(voiceLeadingCost(c, g)).toBe(3);
    expect(heldNotes(c, g)).toEqual([67]);
    const am = optimalNextVoicing(c, 'Am');
    expect(am).toEqual([64, 69, 72]); // E, C held; G→A
    const f = optimalNextVoicing(am, 'F');
    expect(f).toEqual([65, 69, 72]);
    // Default range starts at C4, so C4-E4-G4 → G cannot use B3.
    expect(optimalNextVoicing([60, 64, 67], 'G')).toEqual([62, 67, 71]);
  });

  it('voices every chord tone once within range and an octave span', () => {
    for (const sym of ['C', 'Dm7', 'G7', 'Fmaj7', 'Esus4', 'Cadd9', 'Bdim', 'Am/G', 'E7']) {
      const v = optimalNextVoicing([64, 67, 72], sym);
      const pcs = new Set(v.map(mod12));
      expect([...pcs].sort((a, b) => a - b)).toEqual(
        rightHandPitchClasses(sym).sort((a, b) => a - b),
      );
      expect(Math.min(...v)).toBeGreaterThanOrEqual(RIGHT_HAND_RANGE[0]);
      expect(Math.max(...v)).toBeLessThanOrEqual(RIGHT_HAND_RANGE[1]);
      expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(12);
    }
  });

  it('starts near the middle when there is no previous chord', () => {
    const v = optimalNextVoicing([], 'C');
    expect(v.every((n) => n >= 60 && n <= 84)).toBe(true);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    expect(Math.abs(mean - 72)).toBeLessThan(4);
  });

  it('honours a custom range and throws when nothing fits', () => {
    const v = optimalNextVoicing([48, 52, 55], 'F', [45, 60]);
    expect(v).toEqual([48, 53, 57]);
    expect(() => optimalNextVoicing([], 'C', [61, 62])).toThrow();
  });

  it('beats or equals voiceProgression-style movement on a minor progression', () => {
    const prog = ['Am', 'G', 'F', 'E7', 'Am'];
    let prev = optimalNextVoicing([], prog[0] ?? 'Am');
    for (const sym of prog.slice(1)) {
      const next = optimalNextVoicing(prev, sym);
      expect(voiceLeadingCost(prev, next)).toBeLessThanOrEqual(8);
      expect(chordPitchClasses(sym)).toEqual(expect.arrayContaining([...new Set(next.map(mod12))]));
      prev = next;
    }
  });
});

describe('splitHands', () => {
  it('puts notes below C4 in the left hand', () => {
    expect(splitHands([48, 60, 64, 67])).toEqual({ left: [48], right: [60, 64, 67] });
    expect(splitHands([36, 43, 64, 67, 72])).toEqual({ left: [36, 43], right: [64, 67, 72] });
  });

  it('treats a lowest note more than an octave below the rest as a bass', () => {
    expect(splitHands([60, 76, 79, 84])).toEqual({ left: [60], right: [76, 79, 84] });
    expect(splitHands([60, 72, 76])).toEqual({ left: [], right: [60, 72, 76] }); // exactly 12
  });

  it('keeps a low right hand when nothing is above the split point', () => {
    expect(splitHands([33, 52, 55, 57])).toEqual({ left: [33], right: [52, 55, 57] });
    expect(splitHands([55, 59, 62], { splitPoint: 50 })).toEqual({ left: [], right: [55, 59, 62] });
    expect(splitHands([])).toEqual({ left: [], right: [] });
  });

  it('keeps a close right hand that dips just below C4 (BUG-019)', () => {
    expect(splitHands([59, 62, 67])).toEqual({ left: [], right: [59, 62, 67] }); // B3 D4 G4
    expect(splitHands([57, 60, 64])).toEqual({ left: [], right: [57, 60, 64] }); // A3 C4 E4
    expect(splitHands([55, 60, 64, 67])).toEqual({ left: [], right: [55, 60, 64, 67] }); // gap 5
    expect(splitHands([53, 60, 64, 67])).toEqual({ left: [53], right: [60, 64, 67] }); // gap 7
    expect(splitHands([54, 57, 60])).toEqual({ left: [54], right: [57, 60] }); // below G3
  });

  it('follows the previous right hand down', () => {
    expect(rightHandFloor()).toBe(55);
    expect(rightHandFloor({ prevRight: [57, 60, 65] })).toBe(52);
    expect(rightHandFloor({ prevRight: [64, 67, 72] })).toBe(55);
    expect(splitHands([54, 57, 60], { prevRight: [57, 60, 65] })).toEqual({
      left: [],
      right: [54, 57, 60],
    });
    expect(splitHands([31, 59, 62, 67], { prevRight: [60, 64, 67] })).toEqual({
      left: [31],
      right: [59, 62, 67],
    });
    expect(rightHandRangeAfter([60, 64, 67])).toEqual([55, 84]);
    expect(rightHandRangeAfter([72, 76, 79])).toEqual([55, 91]);
    expect(rightHandRangeAfter([])).toEqual([55, 84]);
  });
});

describe('gradeVoiceLeading', () => {
  it('rates the optimal move as smooth', () => {
    const g = gradeVoiceLeading([48, 64, 67, 72], [43, 62, 67, 71], 'G');
    expect(g).toMatchObject({
      chordOk: true,
      cost: 3,
      optimalCost: 3,
      extraMovement: 0,
      keptCommonTones: 1,
      possibleCommonTones: 1,
      verdict: 'smooth',
    });
  });

  it('rates a parallel jump as jumpy and a mid move as ok', () => {
    // C (C4 E4 G4) → G in root position up high (G4 B4 D5): 7 + 7 + 7 = 21.
    const j = gradeVoiceLeading([60, 64, 67], [67, 71, 74], 'G');
    expect(j.chordOk).toBe(true);
    expect(j.cost).toBe(21);
    expect(j.verdict).toBe('jumpy');
    expect(j.keptCommonTones).toBe(1); // G4 stays down
    // D4 G4 B4 costs 9 while B3 D4 G4 (optimal, range follows the hand) costs 3 → 'ok'.
    const ok = gradeVoiceLeading([60, 64, 67], [62, 67, 71], 'G');
    expect(ok).toMatchObject({ cost: 9, optimalCost: 3, extraMovement: 6, verdict: 'ok' });
  });

  it('grades a right hand dipping below C4 consistently with the optimum (BUG-019)', () => {
    // C4 E4 G4 → B3 D4 G4 is itself the optimal G voicing.
    const g = gradeVoiceLeading([60, 64, 67], [59, 62, 67], 'G');
    expect(g).toMatchObject({ chordOk: true, cost: 3, optimalCost: 3, extraMovement: 0 });
    expect(g.verdict).toBe('smooth');
    // F as A3 C4 F4 → Am as A3 C4 E4: only F→E moves.
    const am = gradeVoiceLeading([57, 60, 65], [57, 60, 64], 'Am');
    expect(am).toMatchObject({ chordOk: true, cost: 1, optimalCost: 1, extraMovement: 0 });
    expect(am.keptCommonTones).toBe(2);
    expect(am.verdict).toBe('smooth');
    // A real left-hand bass is still split off: C2 + C4 E4 G4 → G1 + B3 D4 G4.
    const bass = gradeVoiceLeading([36, 60, 64, 67], [31, 59, 62, 67], 'G');
    expect(bass).toMatchObject({ chordOk: true, cost: 3, optimalCost: 3, extraMovement: 0 });
    expect(bass.verdict).toBe('smooth');
  });

  it('never compares against a voicing that would be read as left hand', () => {
    const prevs = [
      [60, 64, 67],
      [57, 60, 65],
      [59, 62, 67],
      [64, 67, 72],
      [55, 60, 64],
    ];
    const syms = ['C', 'G', 'Am', 'F', 'Dm7', 'G7', 'Esus4', 'Cadd9', 'E7', 'Bdim', 'Csus2'];
    for (const prev of prevs) {
      for (const sym of syms) {
        const g = gradeVoiceLeading(prev, prev, sym);
        // Recompute the optimum the same way and check it splits as one right hand.
        const range = rightHandRangeAfter(prev);
        const best = optimalNextVoicing(prev, sym, range);
        const split = splitHands(best, { prevRight: prev });
        if (split.left.length === 0) expect(g.optimalCost).toBe(voiceLeadingCost(prev, best));
        else expect(g.optimalCost).toBeGreaterThanOrEqual(voiceLeadingCost(prev, best));
      }
    }
  });

  it('compares with the optimal move (Am → F)', () => {
    // Am (A4 C5 E5) → F: optimal A4 C5 F5 (keeps A, C). Playing F4 A4 C5 moves more.
    const g = gradeVoiceLeading([69, 72, 76], [65, 69, 72], 'F');
    expect(g.optimalCost).toBe(1);
    expect(g.possibleCommonTones).toBe(2);
    expect(g.keptCommonTones).toBe(2);
    expect(g.cost).toBe(11);
    expect(g.verdict).toBe('jumpy');
  });

  it('reports wrong chords and handles a missing previous chord', () => {
    expect(gradeVoiceLeading([60, 64, 67], [60, 64, 69], 'F').chordOk).toBe(false);
    const first = gradeVoiceLeading([], [60, 64, 67], 'C');
    expect(first).toMatchObject({ chordOk: true, cost: 0, verdict: 'smooth' });
    expect(gradeVoiceLeading([60, 64, 67], [], 'C').chordOk).toBe(false);
    // Slash chord: left hand provides the bass.
    expect(gradeVoiceLeading([45, 60, 64, 69], [44, 59, 64, 69], 'Am/G#').chordOk).toBe(false);
    expect(gradeVoiceLeading([45, 60, 64, 69], [44, 60, 64, 69], 'Am/G#').chordOk).toBe(true);
    // 7th chord with the 5th omitted is accepted.
    expect(gradeVoiceLeading([57, 60, 64], [52, 62, 68], 'E7').chordOk).toBe(true);
  });

  it('is exported from the index', () => {
    expect(typeof engine.gradeVoiceLeading).toBe('function');
    expect(typeof engine.optimalNextVoicing).toBe('function');
    expect(typeof engine.voiceLeadingCost).toBe('function');
    expect(typeof engine.commonTones).toBe('function');
  });
});
