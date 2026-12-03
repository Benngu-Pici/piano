import { buildSymbol, parseChordSymbol, QUALITY_ALIASES } from './chords';
import {
  alterNote,
  keyScale,
  MAJOR_TONICS,
  mod12,
  normalizeAccidentals,
  parseKey,
  pitchClass,
} from './notes';
import type { Alteration, ChordQuality, DegreeNumber, Key, KeyMode, ScaleDegree } from './types';

/** Diatonic triad quality of each degree (natural minor for minor keys). */
export const DIATONIC_TRIADS: Readonly<Record<KeyMode, readonly ChordQuality[]>> = {
  major: ['', 'm', 'm', '', '', 'm', 'dim'],
  minor: ['m', 'dim', '', 'm', 'm', '', ''],
};

/** Semitone offset from tonic → [degree, alteration], per mode. */
const DEGREE_OF_SEMITONE: Readonly<Record<KeyMode, readonly [DegreeNumber, Alteration][]>> = {
  major: [
    [1, 0],
    [2, -1],
    [2, 0],
    [3, -1],
    [3, 0],
    [4, 0],
    [4, 1],
    [5, 0],
    [6, -1],
    [6, 0],
    [7, -1],
    [7, 0],
  ],
  minor: [
    [1, 0],
    [2, -1],
    [2, 0],
    [3, 0],
    [3, 1],
    [4, 0],
    [4, 1],
    [5, 0],
    [6, 0],
    [6, 1],
    [7, 0],
    [7, 1],
  ],
};

const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

export interface DegreeRef {
  degree: DegreeNumber;
  alter: Alteration;
}

/** Result of {@link parseDegree}. */
export interface ParsedDegree extends DegreeRef {
  /** Explicit quality, or null = use the diatonic triad of that degree (major if altered). */
  quality: ChordQuality | null;
  /** Slash bass degree (relative to the main key), e.g. '7' in '5/7'. */
  bass: DegreeRef | null;
  /** Applied (secondary) chord target, e.g. V/V → `{ degree: 5, alter: 0, mode: 'major' }`. */
  of: (DegreeRef & { mode: KeyMode }) | null;
}

function alterOf(acc: string | undefined): Alteration {
  return acc === 'b' ? -1 : acc === '#' ? 1 : 0;
}

const ARABIC = /^([b#]?)([1-7])([^/]*)(?:\/([b#]?)([1-7]))?$/;
const ROMAN = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([^/]*)(?:\/(.+))?$/;

const ROMAN_UPPER_SUFFIX: Readonly<Record<string, ChordQuality>> = {
  '': '',
  '7': '7',
  '+': 'aug',
};
const ROMAN_LOWER_SUFFIX: Readonly<Record<string, ChordQuality>> = {
  '': 'm',
  '7': 'm7',
  '6': 'm6',
  add9: 'madd9',
  '9': 'm9',
  '°': 'dim',
  o: 'dim',
  '°7': 'dim7',
  o7: 'dim7',
  ø: 'm7b5',
  ø7: 'm7b5',
};

/**
 * Parses a degree token used by progressions.
 *
 * Arabic form: `[b|#]<1-7>[suffix][/[b|#]<1-7>]`, e.g. '1', '6m', '5/7', '6m/5', '4m', '2m7',
 * '57' (V7), '1maj7', '17' (I7), '37' (III7), 'b7'. With no suffix the diatonic triad of the
 * degree is used ('3' → Em in C, '7' → Bdim); altered degrees default to major ('b7' → Bb).
 * Use suffix 'M' for an explicit major triad ('3M' → E in C).
 *
 * Roman form: case gives the third (I, IV, V major; ii, iii, vi, iv minor), suffixes 7, maj7,
 * sus4, add9, 6, °, °7, ø7, + ('III7' → E7 in C, 'vii°' → Bdim). After '/', an arabic digit is a
 * bass degree ('V/7' → G/B) and a numeral is an applied chord ('V/V' → D in C).
 *
 * Returns null when the token is not recognised.
 */
export function parseDegree(token: string): ParsedDegree | null {
  const t = normalizeAccidentals(token.trim());
  const a = ARABIC.exec(t);
  if (a) {
    const suffix = a[3] ?? '';
    let quality: ChordQuality | null = null;
    if (suffix !== '') {
      const q = QUALITY_ALIASES[suffix];
      if (q === undefined) return null;
      quality = q;
    }
    return {
      degree: Number(a[2]) as DegreeNumber,
      alter: alterOf(a[1]),
      quality,
      bass: a[5] ? { degree: Number(a[5]) as DegreeNumber, alter: alterOf(a[4]) } : null,
      of: null,
    };
  }
  const r = ROMAN.exec(t);
  if (!r || r[2] === undefined) return null;
  const numeral = r[2];
  const upper = numeral === numeral.toUpperCase();
  const suffix = r[3] ?? '';
  const quality =
    (upper ? ROMAN_UPPER_SUFFIX[suffix] : ROMAN_LOWER_SUFFIX[suffix]) ?? QUALITY_ALIASES[suffix];
  if (quality === undefined) return null;
  const parsed: ParsedDegree = {
    degree: (ROMANS.indexOf(numeral.toUpperCase() as (typeof ROMANS)[number]) + 1) as DegreeNumber,
    alter: alterOf(r[1]),
    quality,
    bass: null,
    of: null,
  };
  const slash = r[4];
  if (slash !== undefined) {
    const b = /^([b#]?)([1-7])$/.exec(slash);
    const app = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)$/.exec(slash);
    if (b) parsed.bass = { degree: Number(b[2]) as DegreeNumber, alter: alterOf(b[1]) };
    else if (app && app[2] !== undefined) {
      const n = app[2];
      parsed.of = {
        degree: (ROMANS.indexOf(n.toUpperCase() as (typeof ROMANS)[number]) + 1) as DegreeNumber,
        alter: alterOf(app[1]),
        mode: n === n.toUpperCase() ? 'major' : 'minor',
      };
    } else return null;
  }
  return parsed;
}

/** Note name of a (possibly altered) degree of the key, e.g. b7 of C → 'Bb'. */
export function degreeNote(key: Key | string, degree: DegreeNumber, alter: Alteration = 0): string {
  const k = parseKey(key);
  const base = keyScale(k)[degree - 1];
  if (base === undefined) throw new Error(`Cannot build scale for key ${k.tonic}`);
  return alterNote(base, alter);
}

export interface DegreeOptions {
  /**
   * Nashville-number convention: a plain arabic degree means a major triad ('3' → E in C,
   * '6' → A), so minor must be written ('6m'). Default false = diatonic triad ('6' → Am).
   * Roman numerals are unaffected (their case decides).
   */
  plainIsMajor?: boolean;
}

/** Chord symbol for one degree token in a key ('5/7' in C → 'G/B'). Throws on invalid tokens. */
export function degreeToChord(token: string, key: Key | string, opts: DegreeOptions = {}): string {
  const k = parseKey(key);
  const p = parseDegree(token);
  if (!p) throw new Error(`Invalid degree: "${token}"`);
  let home = k;
  if (p.of) home = { tonic: degreeNote(k, p.of.degree, p.of.alter), mode: p.of.mode };
  const root = degreeNote(home, p.degree, p.alter);
  const diatonic = p.alter === 0 && !opts.plainIsMajor;
  const quality = p.quality ?? (diatonic ? (DIATONIC_TRIADS[home.mode][p.degree - 1] ?? '') : '');
  let bass: string | null = null;
  if (p.bass) {
    bass = degreeNote(k, p.bass.degree, p.bass.alter);
    if (pitchClass(bass) === pitchClass(root)) bass = null;
  }
  return buildSymbol(root, quality, bass);
}

/**
 * Realises a list of degree tokens in a key.
 * `progressionInKey(['1','5/7','6m','6m/5','4'], 'C')` → ['C','G/B','Am','Am/G','F'].
 */
export function progressionInKey(
  degrees: readonly string[],
  key: Key | string,
  opts: DegreeOptions = {},
): string[] {
  return degrees.map((d) => degreeToChord(d, key, opts));
}

function locate(pc: number, key: Key): DegreeRef {
  const rel = mod12(pc - pitchClass(key.tonic));
  const entry = DEGREE_OF_SEMITONE[key.mode][rel] ?? [1, 0];
  return { degree: entry[0], alter: entry[1] };
}

function refLabel(r: DegreeRef): string {
  return `${r.alter === -1 ? 'b' : r.alter === 1 ? '#' : ''}${r.degree}`;
}

function mustParseChord(chord: string): NonNullable<ReturnType<typeof parseChordSymbol>> {
  const p = parseChordSymbol(chord);
  if (!p) throw new Error(`Unknown chord symbol: "${chord}"`);
  return p;
}

/**
 * Arabic degree label of a chord in a key — inverse of {@link degreeToChord}.
 * Minor/dim qualities are always written; a major triad is plain unless its degree is minor/dim
 * in the key (then 'M'), so the output parses the same with or without `plainIsMajor`.
 * In C: 'C' → '1', 'Am' → '6m', 'G/B' → '5/7', 'Fm' → '4m', 'E' → '3M', 'E7' → '37',
 * 'Dm7' → '2m7', 'Cmaj7' → '1maj7', 'Bb' → 'b7', 'Bdim' → '7dim'.
 */
export function toDegree(chord: string, key: Key | string): string {
  const k = parseKey(key);
  const p = mustParseChord(chord);
  const r = locate(pitchClass(p.root), k);
  const diatonic = r.alter === 0 ? DIATONIC_TRIADS[k.mode][r.degree - 1] : '';
  // '6/9' would read as a slash degree; '69' is an accepted alias.
  let suffix: string = p.quality === '6/9' ? '69' : p.quality;
  if (p.quality === '' && diatonic !== '') suffix = 'M';
  const bass = p.bass ? `/${refLabel(locate(pitchClass(p.bass), k))}` : '';
  return `${refLabel(r)}${suffix}${bass}`;
}

const MINOR_FAMILY: readonly ChordQuality[] = [
  'm',
  'dim',
  'm6',
  'm7',
  'm7b5',
  'dim7',
  'madd9',
  'm9',
  'mMaj7',
  'm11',
];
const ROMAN_SUFFIX: Readonly<Partial<Record<ChordQuality, string>>> = {
  m: '',
  dim: '°',
  aug: '+',
  m6: '6',
  m7: '7',
  m7b5: 'ø7',
  dim7: '°7',
  madd9: 'add9',
  m9: '9',
  mMaj7: 'maj7',
  m11: '11',
  '6/9': '69',
};

/**
 * Roman numeral of a chord in a key: 'G7' in C → 'V7', 'Am' → 'vi', 'Bdim' → 'vii°',
 * 'E7' → 'III7', 'Fm' → 'iv', 'Bb' → 'bVII', 'G/B' → 'V/7' (bass as arabic degree).
 */
export function toRoman(chord: string, key: Key | string): string {
  const k = parseKey(key);
  const p = mustParseChord(chord);
  const r = locate(pitchClass(p.root), k);
  const base = ROMANS[r.degree - 1] ?? 'I';
  const numeral = MINOR_FAMILY.includes(p.quality) ? base.toLowerCase() : base;
  const suffix = ROMAN_SUFFIX[p.quality] ?? p.quality;
  const prefix = r.alter === -1 ? 'b' : r.alter === 1 ? '#' : '';
  const bass = p.bass ? `/${refLabel(locate(pitchClass(p.bass), k))}` : '';
  return `${prefix}${numeral}${suffix}${bass}`;
}

/**
 * Which minor scale counts as "diatonic" in {@link scaleDegreeOf}:
 * - 'natural'  — natural minor only (default);
 * - 'harmonic' — natural minor plus the raised 7th (leading tone, ♯7);
 * - 'melodic'  — natural minor plus raised 6th and 7th (♯6, ♯7), i.e. both melodic forms.
 */
export type MinorScale = 'natural' | 'harmonic' | 'melodic';

export interface ScaleDegreeOptions {
  /** Ignored for major keys. Default 'natural'. */
  minorScale?: MinorScale;
}

/**
 * Scale degree of a MIDI note in a key: in C, 67 → { degree: 5, alter: 0, label: '5' },
 * 63 → { degree: 3, alter: -1, label: 'b3' }. Returns null for non-integer input.
 *
 * Minor keys are numbered from the minor tonic against the natural minor scale (in A minor:
 * C = '3', F = '6', G = '7', F♯ = '#6', G♯ = '#7', C♯ = '#3'). `opts.minorScale` decides whether
 * ♯6 / ♯7 count as diatonic ('harmonic': ♯7; 'melodic': ♯6 and ♯7); labels are unchanged.
 */
export function scaleDegreeOf(
  midi: number,
  key: Key | string,
  opts: ScaleDegreeOptions = {},
): ScaleDegree | null {
  if (!Number.isInteger(midi)) return null;
  const k = parseKey(key);
  const r = locate(midi, k);
  const scale = opts.minorScale ?? 'natural';
  const raised =
    k.mode === 'minor' &&
    r.alter === 1 &&
    ((r.degree === 7 && scale !== 'natural') || (r.degree === 6 && scale === 'melodic'));
  return { degree: r.degree, alter: r.alter, diatonic: r.alter === 0 || raised, label: refLabel(r) };
}

/** The 12 major keys with conventional spelling (flats preferred). */
export const DEFAULT_KEY_POOL: readonly Key[] = MAJOR_TONICS.map((tonic) => ({
  tonic,
  mode: 'major' as const,
}));

export interface RandomKeyOptions {
  /** Avoid returning this key (e.g. the current one) when the pool allows. */
  exclude?: Key | string;
}

/** Picks a random key from `pool` (default: 12 major keys). `rng` returns [0, 1). */
export function randomKey(
  pool: readonly (Key | string)[] = DEFAULT_KEY_POOL,
  rng: () => number = Math.random,
  opts: RandomKeyOptions = {},
): Key {
  const keys = pool.map((k) => parseKey(k));
  if (keys.length === 0) throw new Error('randomKey: empty pool');
  let choices = keys;
  if (opts.exclude !== undefined) {
    const ex = parseKey(opts.exclude);
    const exPc = pitchClass(ex.tonic);
    const filtered = keys.filter((k) => k.mode !== ex.mode || pitchClass(k.tonic) !== exPc);
    if (filtered.length > 0) choices = filtered;
  }
  const idx = Math.min(choices.length - 1, Math.max(0, Math.floor(rng() * choices.length)));
  return choices[idx] ?? keys[0] ?? { tonic: 'C', mode: 'major' };
}

// ---------------------------------------------------------------------------------------------
// Minor-key Roman numerals (T-120)
// ---------------------------------------------------------------------------------------------

/** Result of {@link parseMinorRoman}. Degrees are relative to the key's natural minor scale. */
export interface MinorRomanChord {
  degree: DegreeNumber;
  /**
   * Alteration of the root relative to the natural minor scale (0 for '♭III', '♭VI', '♭VII',
   * which are written with the parallel-major convention but are natural-minor degrees).
   * For an applied chord on a major target ('V/VI') it is relative to that major scale.
   */
  alter: Alteration;
  quality: ChordQuality;
  /** Bass as a degree of the key (natural minor, same accidental rules), or null. */
  bass: DegreeRef | null;
  /** Applied (secondary) chord target, e.g. 'V7/iv' → `{ degree: 4, alter: 0, mode: 'minor' }`. */
  of: (DegreeRef & { mode: KeyMode }) | null;
}

const MINOR_ROMAN = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([^/]*)(?:\/(.+))?$/;
const NUMERAL_ONLY = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)$/;
const BASS_DEGREE = /^([b#]?)([1-7])$/;

/** Suffixes on a lower-case numeral (the chord has a minor third). */
const MINOR_LOWER_SUFFIX: Readonly<Record<string, ChordQuality>> = {
  ...ROMAN_LOWER_SUFFIX,
  maj7: 'mMaj7',
  '11': 'm11',
};
/** Qualities without a third that either case may carry ('isus4' = 'Isus4'). */
const NO_THIRD: readonly ChordQuality[] = ['sus2', 'sus4', '7sus4', '9sus4', '5', '11'];

function lowerQuality(suffix: string): ChordQuality | undefined {
  const q = MINOR_LOWER_SUFFIX[suffix] ?? QUALITY_ALIASES[suffix];
  if (q === undefined) return undefined;
  return MINOR_FAMILY.includes(q) || NO_THIRD.includes(q) ? q : undefined;
}

function upperQuality(suffix: string): ChordQuality | undefined {
  const q = ROMAN_UPPER_SUFFIX[suffix] ?? QUALITY_ALIASES[suffix];
  if (q === undefined) return undefined;
  return MINOR_FAMILY.includes(q) ? undefined : q;
}

function numeralDegree(n: string): DegreeNumber {
  return (ROMANS.indexOf(n.toUpperCase() as (typeof ROMANS)[number]) + 1) as DegreeNumber;
}

/** ♭ on 3/6/7 is the parallel-major spelling of the natural-minor degree → no alteration. */
function minorAlter(acc: string | undefined, degree: DegreeNumber): Alteration {
  const a = alterOf(acc);
  return a === -1 && (degree === 3 || degree === 6 || degree === 7) ? 0 : a;
}

/**
 * Parses a Roman-numeral token written for a MINOR key.
 *
 * Syntax: `[accidental] numeral [suffix] [/bass | /applied]`
 * - numeral: case gives the third — upper case = major (III, VI, VII, V), lower case = minor
 *   (i, iv, v); 'ii°' / 'viiø7' / 'vii°7' for diminished family.
 * - accidental (♭ ♯ or ASCII b #): relative to the **natural minor** scale of the key.
 *   ♭III, ♭VI, ♭VII are accepted as the usual parallel-major spelling and mean the same as
 *   III, VI, VII. ♯ raises: '♯vii°' = leading-tone diminished (G♯dim in A minor), '♯vi°' = F♯dim.
 *   ♭ on 1/2/4/5 lowers: '♭II' = Neapolitan (B♭ in A minor).
 * - suffix: as for major-key numerals — '7', 'maj7', '6', '9', 'add9', 'sus4', 'sus2', '7sus4',
 *   '+', '°', '°7', 'ø7'… Upper case: '7' = dominant 7th; lower case: '7' = m7, 'maj7' = m(maj7).
 * - `/bass`: an arabic degree **of the key** with the same accidental rules: '/7' and '/♭7' =
 *   natural 7th (G in A minor), '/♯7' = leading tone (G♯), '/♯6' = F♯, '/3' = C, '/5' = E.
 * - `/applied`: a numeral = secondary chord built in that degree's key ('V7/iv' → A7 in A minor,
 *   'V/VI' → C, 'V7/III' → G7). Lower case target = minor key, upper case = major key.
 *   'I7' (major tonic with 7th) is accepted too and gives the same A7.
 *
 * | Token        | A minor | E minor | F♯ minor | Meaning                         |
 * |--------------|---------|---------|----------|---------------------------------|
 * | i            | Am      | Em      | F♯m      | tonic                           |
 * | ii°          | Bdim    | F♯dim   | G♯dim    | supertonic diminished           |
 * | III / ♭III   | C       | G       | A        | relative major                  |
 * | iv / iv7     | Dm/Dm7  | Am/Am7  | Bm/Bm7   | subdominant                     |
 * | v            | Em      | Bm      | C♯m      | natural-minor dominant          |
 * | V / V7       | E / E7  | B / B7  | C♯ / C♯7 | harmonic-minor dominant         |
 * | VI / ♭VI     | F       | C       | D        | submediant                      |
 * | VII / ♭VII   | G       | D       | E        | subtonic                        |
 * | ♯vii°7       | G♯dim7  | D♯dim7  | E♯dim7   | leading-tone diminished 7th     |
 * | i/♯7         | Am/G♯   | Em/D♯   | F♯m/E♯   | bass on the leading tone        |
 * | i/7, i/♭7    | Am/G    | Em/D    | F♯m/E    | bass on the subtonic            |
 * | IV/♯6        | D/F♯    | A/C♯    | B/D♯     | Dorian IV, bass on raised 6th   |
 * | I7, V7/iv    | A7      | E7      | F♯7      | secondary dominant of iv        |
 * | ♭II          | B♭      | F       | G        | Neapolitan                      |
 *
 * Returns null when the token is not recognised.
 */
export function parseMinorRoman(token: string): MinorRomanChord | null {
  const t = normalizeAccidentals(token.trim());
  const r = MINOR_ROMAN.exec(t);
  if (!r || r[2] === undefined) return null;
  const numeral = r[2];
  const suffix = r[3] ?? '';
  const quality = numeral === numeral.toUpperCase() ? upperQuality(suffix) : lowerQuality(suffix);
  if (quality === undefined) return null;
  const degree = numeralDegree(numeral);
  let bass: DegreeRef | null = null;
  let of: MinorRomanChord['of'] = null;
  const slash = r[4];
  if (slash !== undefined) {
    const b = BASS_DEGREE.exec(slash);
    const app = NUMERAL_ONLY.exec(slash);
    if (b) {
      const d = Number(b[2]) as DegreeNumber;
      bass = { degree: d, alter: minorAlter(b[1], d) };
    } else if (app && app[2] !== undefined) {
      const d = numeralDegree(app[2]);
      of = {
        degree: d,
        alter: minorAlter(app[1], d),
        mode: app[2] === app[2].toUpperCase() ? 'major' : 'minor',
      };
    } else return null;
  }
  const alter = of && of.mode === 'major' ? alterOf(r[1]) : minorAlter(r[1], degree);
  return { degree, alter, quality, bass, of };
}

/** The key as a minor key (a major key is replaced by its parallel minor: 'C' → C minor). */
function asMinor(key: Key | string): Key {
  return { tonic: parseKey(key).tonic, mode: 'minor' };
}

/**
 * Chord symbol for one minor-key Roman token (see {@link parseMinorRoman}).
 * Spelling follows the key ('V7' in F♯ minor → 'C#7', 'i/♯7' → 'F#m/E#').
 * A major key is treated as its parallel minor. Throws on invalid tokens.
 */
export function minorRomanToChord(token: string, key: Key | string): string {
  const k = asMinor(key);
  const p = parseMinorRoman(token);
  if (!p) throw new Error(`Invalid minor-key numeral: "${token}"`);
  const home: Key = p.of ? { tonic: degreeNote(k, p.of.degree, p.of.alter), mode: p.of.mode } : k;
  const root = degreeNote(home, p.degree, p.alter);
  let bass: string | null = null;
  if (p.bass) {
    bass = degreeNote(k, p.bass.degree, p.bass.alter);
    if (pitchClass(bass) === pitchClass(root)) bass = null;
  }
  return buildSymbol(root, p.quality, bass);
}

/**
 * Realises minor-key Roman tokens in a minor key (ASCII accidentals in the output; use
 * prettyChord for display). In A minor:
 * - ['i','VI','III','VII'] → ['Am','F','C','G']
 * - ['i','VII','VI','V7'] (Andalusian) → ['Am','G','F','E7']
 * - ['i','i/♯7','i/7','IV/♯6','VI','V7'] (descending bass) → ['Am','Am/G#','Am/G','D/F#','F','E7']
 * - ['I7','iv'] or ['V7/iv','iv'] → ['A7','Dm']
 */
export function minorProgressionInKey(tokens: readonly string[], key: Key | string): string[] {
  return tokens.map((t) => minorRomanToChord(t, key));
}

function prettyAcc(a: Alteration): string {
  return a === -1 ? '♭' : a === 1 ? '♯' : '';
}

/**
 * Minor-key Roman numeral of a chord — inverse of {@link minorRomanToChord} (by pitch class).
 * Degrees are measured against the natural minor scale; output uses ♭/♯ glyphs. In A minor:
 * 'Am' → 'i', 'C' → 'III', 'G' → 'VII', 'E7' → 'V7', 'Em' → 'v', 'Bdim' → 'ii°',
 * 'G#dim7' → '♯vii°7', 'Am/G#' → 'i/♯7', 'D/F#' → 'IV/♯6', 'A7' → 'I7', 'Bb' → '♭II'.
 * A major key is treated as its parallel minor. Throws on unknown chords.
 */
export function toMinorRoman(chord: string, key: Key | string): string {
  const k = asMinor(key);
  const p = mustParseChord(chord);
  const r = locate(pitchClass(p.root), k);
  const base = ROMANS[r.degree - 1] ?? 'I';
  const numeral = MINOR_FAMILY.includes(p.quality) ? base.toLowerCase() : base;
  const suffix = ROMAN_SUFFIX[p.quality] ?? p.quality;
  let bass = '';
  if (p.bass) {
    const b = locate(pitchClass(p.bass), k);
    bass = `/${prettyAcc(b.alter)}${b.degree}`;
  }
  return `${prettyAcc(r.alter)}${numeral}${suffix}${bass}`;
}

/** Minor cadence i–iv–V7–i (harmonic minor: V7 carries the raised leading tone). Am → Am Dm E7 Am. */
export function minorCadence(key: Key | string): string[] {
  return minorProgressionInKey(['i', 'iv', 'V7', 'i'], key);
}
