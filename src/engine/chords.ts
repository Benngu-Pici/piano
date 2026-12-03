import { Interval, Note } from '@tonaljs/tonal';
import { keyScale, mod12, normalizeAccidentals, pitchClass, spellPitchClass } from './notes';
import type {
  ChordMatch,
  ChordQuality,
  ChordTarget,
  Inversion,
  Key,
  MatchReason,
  MatchResult,
  ParsedChord,
} from './types';

interface QualityDef {
  /** Tonal interval names in stacking order (used for spelling). */
  intervals: readonly string[];
  /** Semitones above the root, same order. */
  semitones: readonly number[];
  /** Lower = simpler / more common; used to break ties in identifyChord. */
  rank: number;
  /** How many leading tones count as inversion positions (add9's 9th does not). */
  inversions: number;
}

function def(intervals: string[], rank: number, inversions = intervals.length): QualityDef {
  return {
    intervals,
    semitones: intervals.map((i) => Interval.semitones(i) ?? 0),
    rank,
    inversions,
  };
}

/** Chord qualities understood by the engine. */
export const QUALITIES: Readonly<Record<ChordQuality, QualityDef>> = {
  '': def(['1P', '3M', '5P'], 0),
  m: def(['1P', '3m', '5P'], 0),
  dim: def(['1P', '3m', '5d'], 2),
  aug: def(['1P', '3M', '5A'], 2),
  sus4: def(['1P', '4P', '5P'], 2),
  sus2: def(['1P', '2M', '5P'], 3),
  '6': def(['1P', '3M', '5P', '6M'], 3),
  m6: def(['1P', '3m', '5P', '6M'], 3),
  '7': def(['1P', '3M', '5P', '7m'], 1),
  maj7: def(['1P', '3M', '5P', '7M'], 1),
  m7: def(['1P', '3m', '5P', '7m'], 1),
  m7b5: def(['1P', '3m', '5d', '7m'], 2),
  dim7: def(['1P', '3m', '5d', '7d'], 2),
  '7sus4': def(['1P', '4P', '5P', '7m'], 2),
  add9: def(['1P', '3M', '5P', '9M'], 2, 3),
  madd9: def(['1P', '3m', '5P', '9M'], 2, 3),
  '9': def(['1P', '3M', '5P', '7m', '9M'], 2, 4),
  maj9: def(['1P', '3M', '5P', '7M', '9M'], 2, 4),
  m9: def(['1P', '3m', '5P', '7m', '9M'], 2, 4),
  // Extended qualities (EXTENDED_QUALITIES): understood in symbols, not identified from notes.
  '5': def(['1P', '5P'], 9),
  '6/9': def(['1P', '3M', '5P', '6M', '9M'], 9, 4),
  '7b9': def(['1P', '3M', '5P', '7m', '9m'], 9, 4),
  '7#9': def(['1P', '3M', '5P', '7m', '9A'], 9, 4),
  '7b5': def(['1P', '3M', '5d', '7m'], 9),
  '7#5': def(['1P', '3M', '5A', '7m'], 9),
  '11': def(['1P', '5P', '7m', '9M', '11P'], 9, 1),
  '13': def(['1P', '3M', '5P', '7m', '9M', '13M'], 9, 4),
  add11: def(['1P', '3M', '5P', '11P'], 9, 3),
  mMaj7: def(['1P', '3m', '5P', '7M'], 9),
  'maj7#11': def(['1P', '3M', '5P', '7M', '11A'], 9, 4),
  m11: def(['1P', '3m', '5P', '7m', '9M', '11P'], 9, 4),
  '9sus4': def(['1P', '4P', '5P', '7m', '9M'], 9, 4),
};

/**
 * Qualities accepted in chord symbols (ChordPro, chordToMidi, voicing, transpose) but never
 * returned by identifyChord, so Chord Drill grading keeps its conservative vocabulary.
 */
export const EXTENDED_QUALITIES: readonly ChordQuality[] = [
  '5',
  '6/9',
  '7b9',
  '7#9',
  '7b5',
  '7#5',
  '11',
  '13',
  'add11',
  'mMaj7',
  'maj7#11',
  'm11',
  '9sus4',
];

/** Qualities identifyChord may output. */
const QUALITY_LIST = (Object.keys(QUALITIES) as ChordQuality[]).filter(
  (q) => !EXTENDED_QUALITIES.includes(q),
);

/** 7th / 9th chords whose perfect 5th may be omitted. */
const OMIT5_QUALITIES: readonly ChordQuality[] = ['7', 'maj7', 'm7', '9', 'maj9', 'm9'];

/** Minimum gap (semitones) between the lowest note and the next one for a "single bass". */
const SINGLE_BASS_GAP = 5;

/** Accepted spellings of each quality suffix (after ♭/♯ normalisation). */
export const QUALITY_ALIASES: Readonly<Record<string, ChordQuality>> = {
  '': '',
  M: '',
  maj: '',
  m: 'm',
  min: 'm',
  '-': 'm',
  dim: 'dim',
  '°': 'dim',
  o: 'dim',
  aug: 'aug',
  '+': 'aug',
  sus: 'sus4',
  sus4: 'sus4',
  sus2: 'sus2',
  '6': '6',
  m6: 'm6',
  '7': '7',
  maj7: 'maj7',
  M7: 'maj7',
  ma7: 'maj7',
  Δ: 'maj7',
  Δ7: 'maj7',
  m7: 'm7',
  min7: 'm7',
  '-7': 'm7',
  m7b5: 'm7b5',
  ø: 'm7b5',
  ø7: 'm7b5',
  dim7: 'dim7',
  '°7': 'dim7',
  o7: 'dim7',
  '7sus4': '7sus4',
  '7sus': '7sus4',
  add9: 'add9',
  add2: 'add9',
  '(add9)': 'add9',
  madd9: 'madd9',
  'm(add9)': 'madd9',
  madd2: 'madd9',
  '9': '9',
  maj9: 'maj9',
  M9: 'maj9',
  ma9: 'maj9',
  Δ9: 'maj9',
  m9: 'm9',
  min9: 'm9',
  '-9': 'm9',
  // Extended qualities.
  '5': '5',
  '2': 'sus2',
  '6/9': '6/9',
  '69': '6/9',
  '6add9': '6/9',
  '7b9': '7b9',
  '7-9': '7b9',
  '7#9': '7#9',
  '7+9': '7#9',
  '7b5': '7b5',
  '7-5': '7b5',
  '7#5': '7#5',
  '7+5': '7#5',
  '7+': '7#5',
  '+7': '7#5',
  aug7: '7#5',
  '7aug': '7#5',
  '11': '11',
  '13': '13',
  add11: 'add11',
  add4: 'add11',
  mMaj7: 'mMaj7',
  mmaj7: 'mMaj7',
  mM7: 'mMaj7',
  minMaj7: 'mMaj7',
  'm/maj7': 'mMaj7',
  '-maj7': 'mMaj7',
  mΔ7: 'mMaj7',
  'maj7#11': 'maj7#11',
  'M7#11': 'maj7#11',
  'Δ7#11': 'maj7#11',
  'Δ#11': 'maj7#11',
  m11: 'm11',
  min11: 'm11',
  '-11': 'm11',
  '9sus4': '9sus4',
  '9sus': '9sus4',
};

/**
 * Resolves a quality suffix: exact alias first, then with parentheses / commas / spaces removed
 * ('7(b9)' → '7b9', 'm(maj7)' → 'mmaj7', 'maj7(#11)' → 'maj7#11').
 */
function lookupQuality(suffix: string): ChordQuality | undefined {
  const exact = QUALITY_ALIASES[suffix];
  if (exact !== undefined) return exact;
  const bare = suffix.replace(/[(),\s]/g, '');
  return bare === suffix ? undefined : QUALITY_ALIASES[bare];
}

/** Root, suffix (may contain '/9' as in C6/9) and optional slash bass. */
const LOOSE_CHORD = /^([A-G][#b]?)((?:[^/]|\/(?=9))*)(?:\/([A-G][#b]?))?$/;

/** Splits any chord-like symbol into root / suffix / bass without validating the suffix. */
export function splitChordSymbol(
  symbol: string,
): { root: string; suffix: string; bass: string | null } | null {
  const m = LOOSE_CHORD.exec(normalizeAccidentals(symbol.trim()));
  if (!m || m[1] === undefined) return null;
  return { root: m[1], suffix: m[2] ?? '', bass: m[3] ?? null };
}

/** Parses a chord symbol ('Eb', 'Bbm7', 'G/B', 'C♯m7♭5', 'Fmaj7'). Returns null if unknown. */
export function parseChordSymbol(symbol: string): ParsedChord | null {
  const parts = splitChordSymbol(symbol);
  if (!parts) return null;
  const quality = lookupQuality(parts.suffix);
  if (quality === undefined) return null;
  const bass =
    parts.bass !== null && pitchClass(parts.bass) !== pitchClass(parts.root) ? parts.bass : null;
  return { root: parts.root, quality, bass, symbol: buildSymbol(parts.root, quality, bass) };
}

function mustParse(symbol: string): ParsedChord {
  const p = parseChordSymbol(symbol);
  if (!p) throw new Error(`Unknown chord symbol: "${symbol}"`);
  return p;
}

export function buildSymbol(root: string, quality: ChordQuality, bass: string | null): string {
  return `${root}${quality}${bass ? `/${bass}` : ''}`;
}

/** Spelled chord tones in stacking order, e.g. 'Ebmaj7' → ['Eb','G','Bb','D']. Ignores slash bass. */
export function chordNotes(symbol: string): string[] {
  const p = mustParse(symbol);
  return QUALITIES[p.quality].intervals.map((i) => Note.transpose(p.root, i));
}

/** Sorted unique pitch classes of a chord, including its slash bass. */
export function chordPitchClasses(symbol: string): number[] {
  const p = mustParse(symbol);
  const rootPc = pitchClass(p.root);
  const set = new Set(QUALITIES[p.quality].semitones.map((s) => mod12(rootPc + s)));
  if (p.bass) set.add(pitchClass(p.bass));
  return [...set].sort((a, b) => a - b);
}

/**
 * MIDI notes for a chord in close voicing starting at `octave` (C4 = 60).
 * - `inversion` 1..3 moves that many lower tones up an octave.
 * - A slash bass that is a chord tone (C/E) is voiced as the matching inversion; any other slash
 *   bass (C/D, Am/G with explicit 'slash') is placed below the root-position chord.
 * Throws on unknown symbols or an inversion the chord does not have.
 */
export function chordToMidi(symbol: string, inversion: Inversion = 0, octave = 4): number[] {
  const p = mustParse(symbol);
  const q = QUALITIES[p.quality];
  const rootPc = pitchClass(p.root);
  const tones = q.semitones.map((s) => rootPc + (octave + 1) * 12 + s);
  let inv: Inversion = inversion;
  let bassPc: number | null = null;
  if (p.bass) {
    bassPc = pitchClass(p.bass);
    const idx = q.semitones.findIndex((s) => mod12(rootPc + s) === bassPc);
    inv = idx > 0 && idx < q.inversions ? (idx as Inversion) : 'slash';
  }
  if (inv === 'slash') {
    if (bassPc === null) throw new Error(`Chord "${symbol}" has no slash bass`);
    let bassMidi = bassPc + (octave + 1) * 12;
    const lowest = Math.min(...tones);
    while (bassMidi >= lowest) bassMidi -= 12;
    return [bassMidi, ...tones];
  }
  if (inv >= q.inversions) throw new RangeError(`"${symbol}" has no inversion ${inv}`);
  for (let i = 0; i < inv; i++) tones[i] = (tones[i] ?? 0) + 12;
  return tones.sort((a, b) => a - b);
}

export interface IdentifyOptions {
  /** Spell names according to this key. */
  key?: Key;
  /** Recognise 7/maj7/m7/9/maj9/m9 chords played without their 5th. Default true. */
  allowOmit5?: boolean;
}

interface Candidate {
  rootPc: number;
  quality: ChordQuality;
  omitted5: boolean;
  /** True when the bass was removed before matching (non-chord-tone slash bass). */
  reduced: boolean;
  inversion: Inversion;
  score: number;
}

function maskOf(pcs: Iterable<number>): number {
  let m = 0;
  for (const p of pcs) m |= 1 << p;
  return m;
}

function qualityMask(rootPc: number, semis: readonly number[]): number {
  return maskOf(semis.map((s) => mod12(rootPc + s)));
}

function inversionOf(rootPc: number, quality: ChordQuality, bassPc: number): Inversion {
  const q = QUALITIES[quality];
  const idx = q.semitones.findIndex((s) => mod12(rootPc + s) === bassPc);
  return idx >= 0 && idx < q.inversions ? (idx as Inversion) : 'slash';
}

function collect(
  mask: number,
  bassPc: number,
  allowOmit5: boolean,
  reduced: boolean,
  key: Key | undefined,
  out: Candidate[],
): void {
  for (let rootPc = 0; rootPc < 12; rootPc++) {
    if (!(mask & (1 << rootPc))) continue;
    for (const quality of QUALITY_LIST) {
      const q = QUALITIES[quality];
      let omitted5: boolean;
      if (qualityMask(rootPc, q.semitones) === mask) omitted5 = false;
      else if (
        allowOmit5 &&
        OMIT5_QUALITIES.includes(quality) &&
        qualityMask(
          rootPc,
          q.semitones.filter((s) => s !== 7),
        ) === mask
      )
        omitted5 = true;
      else continue;
      const inversion = reduced ? 'slash' : inversionOf(rootPc, quality, bassPc);
      let score = q.rank;
      if (inversion === 'slash') score += 15;
      else if (inversion !== 0) score += 10;
      if (omitted5) score += 3;
      if (reduced) score += 1;
      if (key && !keyHas(key, rootPc)) score += 0.5;
      out.push({ rootPc, quality, omitted5, reduced, inversion, score });
    }
  }
}

function keyHas(key: Key, pc: number): boolean {
  return keyScale(key).some((n) => Note.chroma(n) === pc);
}

/**
 * Names the chord formed by MIDI notes. Octave spread and doubled notes are ignored; the lowest
 * note is the bass. Ties are broken by preferring root position, then simpler qualities
 * (C E G A over C → C6, over A → Am7). A single low bass (≥ 5 semitones below the next note)
 * that is the root of a supported quality always wins over slash readings (C2 + E G Bb D → C9). Returns null for fewer than 3 distinct pitch classes or
 * an unrecognised set.
 */
export function identifyChord(
  midiNotes: readonly number[],
  opts: IdentifyOptions = {},
): ChordMatch | null {
  if (midiNotes.length === 0) return null;
  const allowOmit5 = opts.allowOmit5 ?? true;
  const lowest = Math.min(...midiNotes);
  const bassPc = mod12(lowest);
  const pcs = [...new Set(midiNotes.map(mod12))].sort((a, b) => a - b);
  if (pcs.length < 3) return null;
  const mask = maskOf(pcs);
  const candidates: Candidate[] = [];
  collect(mask, bassPc, allowOmit5, false, opts.key, candidates);
  const bassCount = midiNotes.filter((n) => mod12(n) === bassPc).length;
  if (bassCount === 1 && pcs.length >= 4) {
    collect(mask & ~(1 << bassPc), bassPc, allowOmit5, true, opts.key, candidates);
  }
  // A lone low bass (gap ≥ SINGLE_BASS_GAP to the next note) that roots a supported chord is
  // read as that root: C2 + E G Bb D → C9, never Em7b5/C.
  const sorted = [...midiNotes].sort((a, b) => a - b);
  const gap = (sorted[1] ?? lowest) - lowest;
  const rooted = candidates.filter((c) => c.inversion === 0 && c.rootPc === bassPc);
  const pool = gap >= SINGLE_BASS_GAP && rooted.length > 0 ? rooted : candidates;
  let best: Candidate | undefined;
  for (const c of pool) if (!best || c.score < best.score) best = c;
  if (!best) return null;

  const root = spellPitchClass(best.rootPc, opts.key);
  const chordTones = QUALITIES[best.quality].intervals.map((i) => Note.transpose(root, i));
  const bass =
    chordTones.find((n) => Note.chroma(n) === bassPc) ?? spellPitchClass(bassPc, opts.key);
  const slashBass = best.inversion === 0 ? null : bass;
  return {
    symbol: buildSymbol(root, best.quality, slashBass),
    root,
    quality: best.quality,
    bass,
    inversion: best.inversion,
    pitchClasses: pcs,
    omitted5: best.omitted5,
  };
}

export interface MatchOptions {
  /** Accept 7/maj7/m7/9/maj9/m9 chords played without the 5th. Default false. */
  allowOmit5?: boolean;
}

/**
 * Grades played notes against a target chord (Chord Drill). Pitch-class sets must be equal;
 * when `target.inversion` is given (or the symbol has a slash bass) the lowest note must match.
 */
export function matchesTarget(
  midiNotes: readonly number[],
  target: ChordTarget,
  opts: MatchOptions = {},
): MatchResult {
  const p = mustParse(target.symbol);
  const q = QUALITIES[p.quality];
  const rootPc = pitchClass(p.root);
  const want = new Set(chordPitchClasses(target.symbol));
  const played = new Set(midiNotes.map(mod12));
  let missing = [...want].filter((pc) => !played.has(pc));
  const extra = [...played].filter((pc) => !want.has(pc)).sort((a, b) => a - b);
  const fifthPc = mod12(rootPc + 7);
  if (
    opts.allowOmit5 &&
    OMIT5_QUALITIES.includes(p.quality) &&
    missing.length === 1 &&
    missing[0] === fifthPc
  )
    missing = [];
  missing.sort((a, b) => a - b);

  const result = (reason: MatchReason): MatchResult => ({
    ok: reason === 'ok',
    reason,
    missing,
    extra,
  });
  if (missing.length > 0 && extra.length > 0) return result('wrong-notes');
  if (missing.length > 0) return result('missing-notes');
  if (extra.length > 0) return result('extra-notes');

  let requiredBass: number | null = null;
  if (p.bass) requiredBass = pitchClass(p.bass);
  else if (typeof target.inversion === 'number') {
    const s = q.semitones[target.inversion];
    if (s === undefined || target.inversion >= q.inversions)
      throw new RangeError(`"${target.symbol}" has no inversion ${target.inversion}`);
    requiredBass = mod12(rootPc + s);
  }
  if (requiredBass !== null && mod12(Math.min(...midiNotes)) !== requiredBass)
    return result('wrong-inversion');
  return result('ok');
}

/** Display form of a chord symbol: 'Bbm7b5/Ab' → 'B♭m7♭5/A♭'. Unknown text is returned as-is. */
export function prettyChord(symbol: string): string {
  const parts = splitChordSymbol(symbol);
  if (!parts) return symbol;
  const suffix = parts.suffix.replace(/b(?=\d)/g, '♭').replace(/#(?=\d)/g, '♯');
  const pretty = (n: string): string => n.replace(/b/g, '♭').replace(/#/g, '♯');
  return `${pretty(parts.root)}${suffix}${parts.bass ? `/${pretty(parts.bass)}` : ''}`;
}
