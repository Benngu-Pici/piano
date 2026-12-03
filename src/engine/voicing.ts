import { parseChordSymbol, QUALITIES } from './chords';
import { mod12, pitchClass } from './notes';

export interface VoiceProgressionOptions {
  /** Octave of the right-hand centre (4 → around C4 = 60). Default 4. */
  octave?: number;
  /** Add a bass note (root or slash bass) at least an octave below the right hand. Default false. */
  bass?: boolean;
}

/** Lowest right-hand note relative to the centre C, inclusive range. */
const RH_LOW = -3;
const RH_HIGH = 8;
/** Preferred average pitch of the right hand relative to the centre C. */
const RH_TARGET = 5;
/** Lowest allowed bass relative to the centre C. */
const BASS_LOW = -26;
/** Preferred bass for the first chord, relative to the centre C. */
const BASS_TARGET = -15;

/** All close-position voicings (every rotation) of `pcs` whose lowest note is in [lo, hi]. */
function closeVoicings(pcs: readonly number[], lo: number, hi: number): number[][] {
  const out: number[][] = [];
  for (let start = lo; start <= hi; start++) {
    const r = pcs.indexOf(mod12(start));
    if (r === -1) continue;
    const notes = [start];
    for (let k = 1; k < pcs.length; k++) {
      const pc = pcs[(r + k) % pcs.length] ?? 0;
      const prev = notes[notes.length - 1] ?? start;
      notes.push(prev + mod12(pc - prev));
    }
    out.push(notes);
  }
  return out;
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Total movement between two voicings: each note to its nearest note in the other, both ways. */
function distance(a: readonly number[], b: readonly number[]): number {
  const oneWay = (x: readonly number[], y: readonly number[]): number =>
    x.reduce((sum, n) => sum + Math.min(...y.map((m) => Math.abs(n - m))), 0);
  return oneWay(a, b) + oneWay(b, a);
}

/**
 * MIDI voicings for a chord progression with smooth voice leading, for playback.
 * The right hand uses close-position voicings (lowest note between A3 and G#4 for octave 4)
 * chosen to minimise movement from the previous chord (common tones stay put); the first
 * chord sits closest to the centre. Slash chords keep their bass audible: a chord-tone bass
 * becomes the lowest right-hand note, otherwise it is added below. With `bass: true` a
 * root / slash-bass note is added at least an octave below the right hand, moving to the
 * nearest octave each time. N.C. and unknown symbols give an empty voicing. Deterministic.
 */
export function voiceProgression(
  chords: readonly string[],
  opts: VoiceProgressionOptions = {},
): number[][] {
  const centre = ((opts.octave ?? 4) + 1) * 12;
  let prevRh: number[] | null = null;
  let prevBass: number | null = null;
  return chords.map((symbol) => {
    const p = parseChordSymbol(symbol);
    if (!p) return [];
    const rootPc = pitchClass(p.root);
    const pcs = [...new Set(QUALITIES[p.quality].semitones.map((s) => mod12(s)))]
      .sort((a, b) => a - b)
      .map((s) => mod12(rootPc + s));
    const bassPc = p.bass === null ? rootPc : pitchClass(p.bass);
    let candidates = closeVoicings(pcs, centre + RH_LOW, centre + RH_HIGH);
    const slashInChord = p.bass !== null && pcs.includes(bassPc);
    if (slashInChord && !opts.bass) {
      candidates = candidates.filter((v) => mod12(v[0] ?? 0) === bassPc);
    }

    let rh = candidates[0] ?? [];
    let best = Infinity;
    for (const v of candidates) {
      const drift = Math.abs(mean(v) - (centre + RH_TARGET));
      const cost = prevRh ? distance(prevRh, v) + drift / 4 : drift;
      if (cost < best) {
        best = cost;
        rh = v;
      }
    }
    prevRh = rh;
    const low = Math.min(...rh);

    let extra: number | null = null;
    if (opts.bass) {
      const target = prevBass ?? centre + BASS_TARGET;
      let pick = Infinity;
      for (let n = centre + BASS_LOW; n <= low - 12; n++) {
        if (mod12(n) === bassPc && Math.abs(n - target) < Math.abs(pick - target)) pick = n;
      }
      extra = pick;
      prevBass = pick;
    } else if (p.bass !== null && !slashInChord) {
      extra = low - 1 - mod12(low - 1 - bassPc);
    }
    return extra === null ? rh : [extra, ...rh];
  });
}
