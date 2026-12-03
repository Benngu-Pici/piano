import { detectPitch, PITCH_MAX_FREQ, PITCH_MIN_FREQ } from '../mic/pitch';
import { centsBetween, midiHz, PIANO_PARTIALS, rng, synth } from './micSignals';

const SR = 48000;
const N = 2048;

describe('detectPitch (YIN)', () => {
  it('range is C2..C7', () => {
    expect(PITCH_MIN_FREQ).toBeCloseTo(65.41, 1);
    expect(PITCH_MAX_FREQ).toBeCloseTo(2093.0, 0);
  });

  it.each([36, 40, 48, 57, 60, 69, 72, 84, 90, 96])('pure sine MIDI %i within 10 cents', (m) => {
    const f = midiHz(m);
    const r = detectPitch(synth([{ freq: f }], N, SR), SR);
    expect(r).not.toBeNull();
    expect(Math.abs(centsBetween(r!.freq, f))).toBeLessThan(10);
    expect(r!.clarity).toBeGreaterThan(0.9);
  });

  it('works at 44.1 kHz too', () => {
    const f = midiHz(45);
    const r = detectPitch(synth([{ freq: f }], N, 44100), 44100);
    expect(Math.abs(centsBetween(r!.freq, f))).toBeLessThan(10);
  });

  it.each([36, 43, 48, 55, 60, 64, 67, 72, 79, 84])(
    'piano-like tone (fundamental weaker than 2nd partial, inharmonic) MIDI %i: no octave error',
    (m) => {
      const f = midiHz(m);
      const sig = synth([{ freq: f, partials: PIANO_PARTIALS, inharmonicity: 0.0004 }], N, SR);
      const r = detectPitch(sig, SR);
      expect(r).not.toBeNull();
      expect(Math.abs(centsBetween(r!.freq, f))).toBeLessThan(10);
    },
  );

  it('very weak fundamental (0.1 vs 1.0 second partial) still reports the fundamental', () => {
    const f = midiHz(48);
    const sig = synth([{ freq: f, partials: [0.1, 1, 0.5, 0.5, 0.3] }], N, SR);
    const r = detectPitch(sig, SR);
    expect(Math.abs(centsBetween(r!.freq, f))).toBeLessThan(10);
  });

  it.each([45, 60, 76])('piano-like tone + noise (SNR ≈ 20 dB) MIDI %i within 10 cents', (m) => {
    const f = midiHz(m);
    const sig = synth([{ freq: f, partials: PIANO_PARTIALS, amp: 0.2 }], N, SR, {
      noise: 0.05,
      seed: m,
    });
    const r = detectPitch(sig, SR);
    expect(r).not.toBeNull();
    expect(Math.abs(centsBetween(r!.freq, f))).toBeLessThan(10);
  });

  it('returns null for silence', () => {
    expect(detectPitch(new Float32Array(N), SR)).toBeNull();
  });

  it('white noise is null or has low clarity', () => {
    const rand = rng(3);
    const buf = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const r = detectPitch(buf, SR);
    expect(r === null || r.clarity < 0.75).toBe(true);
  });

  it('below C2 is rejected (no subharmonic guess)', () => {
    const r = detectPitch(synth([{ freq: 40 }], N, SR), SR);
    expect(r === null || Math.abs(centsBetween(r.freq, 40)) > 100).toBe(true);
    if (r) expect(r.freq).toBeGreaterThanOrEqual(PITCH_MIN_FREQ * 0.97);
  });
});
