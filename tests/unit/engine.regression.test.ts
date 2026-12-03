import { describe, expect, it } from 'vitest';
import { chordToMidi, identifyChord, matchesTarget } from '@/engine';

// Helpers: MIDI numbers (C4 = 60).
const C2 = 36;
const G2 = 43;
const A1 = 33;
const E4 = 64;
const G4 = 67;
const C5 = 72;
const C4 = 60;

describe('identifyChord — two-hand spread voicings (QA regression)', () => {
  it('LH C2+G2, RH E4 G4 C5 → C (root position, doubled root & 5th)', () => {
    const m = identifyChord([C2, G2, E4, G4, C5]);
    expect(m?.symbol).toBe('C');
    expect(m?.inversion).toBe(0);
    expect(m?.omitted5).toBe(false);
  });

  it('LH A1, RH C4 E4 G4 → Am7 (not C6/A or C/A)', () => {
    const m = identifyChord([A1, C4, E4, G4]);
    expect(m?.symbol).toBe('Am7');
    expect(m?.inversion).toBe(0);
  });

  it('LH E2, RH C4 E4 G4 → C/E (doubled bass still 1st inversion)', () => {
    expect(identifyChord([40, C4, E4, G4])?.symbol).toBe('C/E');
  });

  it('LH G1+G2, RH C4 E4 → C/G (2nd inversion, 2 octaves spread)', () => {
    const m = identifyChord([31, G2, C4, E4]);
    expect(m?.symbol).toBe('C/G');
    expect(m?.inversion).toBe(2);
  });

  it('LH F2, RH A3 C4 E4 → Fmaj7 spread across 3 octaves', () => {
    expect(identifyChord([41, 57, 60, 64])?.symbol).toBe('Fmaj7');
  });

  it('LH D2, RH F#3 C4 → D7 with omitted 5th', () => {
    const m = identifyChord([38, 54, 60]);
    expect(m?.symbol).toBe('D7');
    expect(m?.omitted5).toBe(true);
  });

  it('LH G2 (bass non-chord tone), RH A3 C4 E4 → Am7/G', () => {
    // A C E + bass G = Am7 3rd inversion
    expect(identifyChord([G2, 57, 60, 64])?.symbol).toBe('Am7/G');
  });

  it('fewer than 3 pitch classes (octaves + 5th) → null', () => {
    expect(identifyChord([C2, G2, C4, G4, C5])).toBeNull();
  });

  it('is independent of input order', () => {
    expect(identifyChord([C5, E4, C2, G4, G2])?.symbol).toBe('C');
  });
});

describe('identifyChord — flat spelling of Eb major and Bbm7 inversions', () => {
  const Eb3 = 51;
  const G3 = 55;
  const Bb3 = 58;

  it.each([
    [[Eb3, G3, Bb3], 'Eb', 0],
    [[G3, Bb3, Eb3 + 12], 'Eb/G', 1],
    [[Bb3, Eb3 + 12, G3 + 12], 'Eb/Bb', 2],
  ] as const)('%j → %s (inversion %s)', (notes, symbol, inv) => {
    const m = identifyChord(notes);
    expect(m?.symbol).toBe(symbol);
    expect(m?.root).toBe('Eb');
    expect(m?.inversion).toBe(inv);
    expect(m?.symbol).not.toMatch(/#/);
  });

  it('Eb inversions with octave-spread LH bass are spelled with flats', () => {
    expect(identifyChord([31, 51, 58, 67])?.symbol).toBe('Eb/G'); // G1 + Eb3 Bb3 G4
    expect(identifyChord([34, 46, 63, 67])?.symbol).toBe('Eb/Bb'); // Bb1 Bb2 + Eb4 G4
  });

  // Bbm7 = Bb Db F Ab
  const Bb2 = 46;
  const Db3 = 49;
  const F3 = 53;
  const Ab3 = 56;

  it('Bbm7 root position → Bbm7', () => {
    const m = identifyChord([Bb2, Db3, F3, Ab3]);
    expect(m?.symbol).toBe('Bbm7');
    expect(m?.root).toBe('Bb');
  });

  it('Bbm7 1st inversion (Db bass) is enharmonic to Db6 — engine prefers Db6 by design', () => {
    // Documented tie-break: root-position 6 chord beats 1st-inversion m7 (C E G A over C → C6).
    const m = identifyChord([Db3, F3, Ab3, Bb3]);
    expect(m?.symbol).toBe('Db6');
    expect(m?.symbol).not.toMatch(/#/);
  });

  it('Bbm7 2nd inversion → Bbm7/F', () => {
    const m = identifyChord([F3, Ab3, Bb3, Db3 + 12]);
    expect(m?.symbol).toBe('Bbm7/F');
    expect(m?.inversion).toBe(2);
  });

  it('Bbm7 3rd inversion → Bbm7/Ab', () => {
    const m = identifyChord([Ab3, Bb3, Db3 + 12, F3 + 12]);
    expect(m?.symbol).toBe('Bbm7/Ab');
    expect(m?.inversion).toBe(3);
  });

  it.each([0, 1, 2, 3] as const)('chordToMidi(Bbm7, %s) is accepted by matchesTarget', (inv) => {
    const notes = chordToMidi('Bbm7', inv, 3);
    expect(matchesTarget(notes, { symbol: 'Bbm7', inversion: inv }).ok).toBe(true);
  });

  it.each([0, 1, 2] as const)('chordToMidi(Eb, %s) is accepted by matchesTarget', (inv) => {
    const notes = chordToMidi('Eb', inv, 4);
    expect(matchesTarget(notes, { symbol: 'Eb', inversion: inv }).ok).toBe(true);
  });
});

describe('matchesTarget — doubled notes (QA regression)', () => {
  it('doubled root/5th across octaves still matches C', () => {
    expect(matchesTarget([C2, G2, C4, E4, G4, C5], { symbol: 'C' })).toMatchObject({
      ok: true,
      reason: 'ok',
      missing: [],
      extra: [],
    });
  });

  it('doubled bass E (E2 E3) matches C 1st inversion', () => {
    expect(matchesTarget([40, 52, C4, G4], { symbol: 'C', inversion: 1 }).ok).toBe(true);
  });

  it('doubled notes with G in bass → wrong-inversion for inversion 1', () => {
    const r = matchesTarget([G2, C4, E4, G4, C5], { symbol: 'C', inversion: 1 });
    expect(r.reason).toBe('wrong-inversion');
  });

  it('slash symbol C/E requires E in bass even with doubled E above', () => {
    expect(matchesTarget([C2, E4, G4, 76], { symbol: 'C/E' }).reason).toBe('wrong-inversion');
    expect(matchesTarget([40, C4, E4, G4], { symbol: 'C/E' }).ok).toBe(true);
  });

  it('no inversion given → any bass accepted', () => {
    expect(matchesTarget([G2, C4, E4, C5], { symbol: 'C' }).ok).toBe(true);
  });

  it('doubled notes do not mask a missing tone', () => {
    const r = matchesTarget([C2, C4, G4, C5], { symbol: 'C' });
    expect(r.reason).toBe('missing-notes');
    expect(r.missing).toEqual([4]);
  });

  it('doubled notes do not mask an extra tone', () => {
    const r = matchesTarget([C2, C4, E4, G4, 70, 82], { symbol: 'C' });
    expect(r.reason).toBe('extra-notes');
    expect(r.extra).toEqual([10]);
  });

  it('Bbm7 doubled Bb with flats-spelled symbol input (unicode ♭)', () => {
    expect(matchesTarget([34, 46, 49, 53, 56, 58], { symbol: 'B♭m7' }).ok).toBe(true);
  });
});
