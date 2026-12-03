import {
  chromaFromSpectrum,
  magnitudeSpectrum,
  matchChroma,
  matchChromaDetailed,
} from '../mic/chroma';
import { midiHz, PIANO_PARTIALS, synth } from './micSignals';

const SR = 48000;
const N = 8192;

function chordSignal(notes: number[], noise = 0.01) {
  return synth(
    notes.map((m) => ({
      freq: midiHz(m),
      partials: PIANO_PARTIALS,
      inharmonicity: 0.0003,
      amp: 0.1,
    })),
    N,
    SR,
    { noise },
  );
}

const C_MAJ = [0, 4, 7];
const A_MIN = [9, 0, 4];
const FS_MAJ = [6, 10, 1];

describe('chroma', () => {
  it('single A4 sine → chroma peak at pitch class 9', () => {
    const c = chromaFromSpectrum(magnitudeSpectrum(synth([{ freq: 440 }], N, SR)), SR, N);
    expect(c[9]).toBe(1);
    for (let i = 0; i < 12; i++) if (i !== 9) expect(c[i]).toBeLessThan(0.05);
  });

  it.each([
    ['root position C4 E4 G4', [60, 64, 67]],
    ['with bass C3 + C4 E4 G4', [48, 60, 64, 67]],
    ['first inversion E3 G3 C4', [52, 55, 60]],
    ['open voicing C3 G3 E4 C5', [48, 55, 64, 72]],
  ])('C major (%s): score C > Am > F#', (_, notes) => {
    const c = chromaFromSpectrum(magnitudeSpectrum(chordSignal(notes)), SR, N);
    const sC = matchChroma(c, C_MAJ);
    const sAm = matchChroma(c, A_MIN);
    const sFs = matchChroma(c, FS_MAJ);
    expect(sC).toBeGreaterThan(sAm);
    expect(sAm).toBeGreaterThan(sFs);
    expect(sC).toBeGreaterThan(0.75);
    expect(sAm).toBeLessThan(0.6);
    expect(sFs).toBeLessThan(0.2);
  });

  it('A minor chord matches Am best', () => {
    const c = chromaFromSpectrum(magnitudeSpectrum(chordSignal([57, 60, 64])), SR, N);
    expect(matchChroma(c, A_MIN)).toBeGreaterThan(matchChroma(c, C_MAJ));
  });

  it('accepts dB spectra (AnalyserNode.getFloatFrequencyData) and tuning offset', () => {
    const detune = 2 ** (40 / 1200); // đàn cao 40 cent
    const sig = synth(
      [60, 64, 67].map((m) => ({ freq: midiHz(m) * detune, partials: PIANO_PARTIALS, amp: 0.1 })),
      N,
      SR,
    );
    const db = Array.from(magnitudeSpectrum(sig), (v) => 20 * Math.log10(v + 1e-12));
    const untuned = matchChroma(chromaFromSpectrum(db, SR, N, { scale: 'db' }), C_MAJ);
    const tuned = matchChroma(
      chromaFromSpectrum(db, SR, N, { scale: 'db', tuningCents: 40 }),
      C_MAJ,
    );
    expect(tuned).toBeGreaterThan(0.75);
    expect(tuned).toBeGreaterThan(untuned);
  });

  it('matchChroma edge cases', () => {
    expect(matchChroma(new Float64Array(12), C_MAJ)).toBe(0);
    expect(matchChroma([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [])).toBe(0);
    const perfect = matchChromaDetailed([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [0, 4, 7]);
    expect(perfect.score).toBeCloseTo(1, 6);
    expect(perfect.coverage).toBe(1);
    // pitch class ngoài 0..11 được quy về
    expect(matchChroma([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [12, 16, -5])).toBeCloseTo(1, 6);
  });

  it('silence → zero chroma', () => {
    const c = chromaFromSpectrum(new Float64Array(N / 2), SR, N);
    expect(Array.from(c).every((v) => v === 0)).toBe(true);
  });
});
