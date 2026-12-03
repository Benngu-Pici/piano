/** Mode of a key. Minor keys use the natural minor scale for degree numbering. */
export type KeyMode = 'major' | 'minor';

/** A musical key, e.g. `{ tonic: 'Eb', mode: 'major' }`. Tonic uses ASCII accidentals. */
export interface Key {
  tonic: string;
  mode: KeyMode;
}

/** Spelling preference: a key (diatonic notes spelled from its scale) or an accidental family. */
export type Spelling = Key | 'flat' | 'sharp';

/** Canonical chord quality suffixes (the part after the root in a symbol like `Bbm7`). */
export type ChordQuality =
  | ''
  | 'm'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | '6'
  | 'm6'
  | '7'
  | 'maj7'
  | 'm7'
  | 'm7b5'
  | 'dim7'
  | '7sus4'
  | 'add9'
  | 'madd9'
  | '9'
  | 'maj9'
  | 'm9'
  // Extended qualities: parsed, voiced and transposed, but never output by identifyChord.
  | '5'
  | '6/9'
  | '7b9'
  | '7#9'
  | '7b5'
  | '7#5'
  | '11'
  | '13'
  | 'add11'
  | 'mMaj7'
  | 'maj7#11'
  | 'm11'
  | '9sus4';

/** 0 = root position, 1..3 = inversion, 'slash' = bass is not a positional chord tone. */
export type Inversion = 0 | 1 | 2 | 3 | 'slash';

/** A parsed, validated chord symbol. */
export interface ParsedChord {
  /** Root name, ASCII accidentals, e.g. 'Eb'. */
  root: string;
  quality: ChordQuality;
  /** Explicit slash bass (e.g. 'B' in 'G/B'), or null. */
  bass: string | null;
  /** Canonical symbol, e.g. 'Ebmaj7', 'G/B'. */
  symbol: string;
}

/** Result of {@link identifyChord}. */
export interface ChordMatch {
  /** Canonical symbol incl. slash bass when not in root position, e.g. 'C/E', 'Am7/G'. */
  symbol: string;
  root: string;
  quality: ChordQuality;
  /** Name of the lowest sounding note's pitch class. */
  bass: string;
  inversion: Inversion;
  /** Sorted unique pitch classes (0..11) that were played. */
  pitchClasses: number[];
  /** True when the chord was recognised as a 7th chord with its 5th omitted. */
  omitted5: boolean;
}

export type MatchReason =
  'ok' | 'wrong-notes' | 'wrong-inversion' | 'missing-notes' | 'extra-notes';

export interface ChordTarget {
  symbol: string;
  inversion?: Inversion;
}

export interface MatchResult {
  ok: boolean;
  reason: MatchReason;
  /** Pitch classes required but not played. */
  missing: number[];
  /** Pitch classes played but not part of the target. */
  extra: number[];
}

export type DegreeNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Alteration = -1 | 0 | 1;

/** Result of {@link scaleDegreeOf}. */
export interface ScaleDegree {
  degree: DegreeNumber;
  /** -1 = flat, 1 = sharp relative to the key's scale. */
  alter: Alteration;
  /** True when the note belongs to the key's scale. */
  diatonic: boolean;
  /** Display label such as '5', 'b3', '#4'. */
  label: string;
}
