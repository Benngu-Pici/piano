import { Key as TonalKey, Note } from '@tonaljs/tonal';
import type { Key, KeyMode, Spelling } from './types';

/** Pitch-class names using flats only. */
export const FLAT_NAMES = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;
/** Pitch-class names using sharps only. */
export const SHARP_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;
/** Neutral default names (most common spelling in pop lead sheets). */
export const DEFAULT_NAMES = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

/** Standard tonic names for the 12 major keys (flats preferred, Gb over F#). */
export const MAJOR_TONICS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;
/** Standard tonic names for the 12 minor keys. */
export const MINOR_TONICS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'Bb',
  'B',
] as const;

export function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

/** Converts ♭/♯ to ASCII b/#. */
export function normalizeAccidentals(s: string): string {
  return s.replace(/♭/g, 'b').replace(/♯/g, '#');
}

/** Pitch class (0..11) of a note name such as 'Eb', 'F#4', 'B♭'. Throws on invalid input. */
export function pitchClass(note: string): number {
  const n = Note.get(normalizeAccidentals(note.trim()));
  if (n.empty) throw new Error(`Invalid note name: "${note}"`);
  return n.chroma;
}

/** Notes of the key's scale (natural minor for minor keys). */
export function keyScale(key: Key): readonly string[] {
  return key.mode === 'major'
    ? TonalKey.majorKey(key.tonic).scale
    : TonalKey.minorKey(key.tonic).natural.scale;
}

/** True when the key signature uses flats (F, Bb, Eb, … and their relative minors). */
export function keyPrefersFlats(key: Key): boolean {
  const major = key.mode === 'major' ? key.tonic : TonalKey.minorKey(key.tonic).relativeMajor;
  return major === 'F' || major.includes('b');
}

function namesFor(spelling: Spelling | undefined): readonly string[] {
  if (spelling === 'flat') return FLAT_NAMES;
  if (spelling === 'sharp') return SHARP_NAMES;
  if (spelling === undefined) return DEFAULT_NAMES;
  const scale = keyScale(spelling);
  if (scale.every((n) => n.length === 1)) return DEFAULT_NAMES;
  return keyPrefersFlats(spelling) ? FLAT_NAMES : SHARP_NAMES;
}

/**
 * Spells a pitch class. With a key, diatonic notes use the scale spelling (Cb in Gb major);
 * other notes follow the key's accidental family. Without spelling, uses {@link DEFAULT_NAMES}.
 */
export function spellPitchClass(pc: number, spelling?: Spelling): string {
  const p = mod12(pc);
  if (spelling !== undefined && typeof spelling !== 'string') {
    const hit = keyScale(spelling).find((n) => Note.chroma(n) === p);
    if (hit !== undefined) return hit;
  }
  return namesFor(spelling)[p] ?? 'C';
}

/** MIDI number → name with octave (60 → 'C4'), spelled like {@link spellPitchClass}. */
export function midiToNoteName(midi: number, spelling?: Spelling): string {
  const name = spellPitchClass(midi, spelling);
  let octave = Math.floor(midi / 12) - 1;
  if (name.startsWith('Cb')) octave += 1;
  if (name.startsWith('B#')) octave -= 1;
  return `${name}${octave}`;
}

/** Display form of a note: 'Eb4' → 'E♭4', 'F#' → 'F♯'. Works inside longer strings too. */
export function prettyNote(name: string): string {
  return name.replace(/([A-G])(bb|##|b|#)/g, (_m, letter: string, acc: string) => {
    const pretty = acc.replace(/b/g, '♭').replace(/#/g, '♯');
    return `${letter}${pretty}`;
  });
}

/**
 * Parses a key: a Key object, or strings like 'C', 'Eb', 'Am', 'F#m', 'Bb minor', 'D major'.
 * Throws on invalid input.
 */
export function parseKey(input: Key | string): Key {
  if (typeof input !== 'string') {
    pitchClass(input.tonic);
    return { tonic: normalizeAccidentals(input.tonic), mode: input.mode };
  }
  const m = /^([A-Ga-g])([#b]?)\s*(m|min|minor|maj|major|M)?$/.exec(
    normalizeAccidentals(input.trim()),
  );
  if (!m) throw new Error(`Invalid key: "${input}"`);
  const tonic = `${(m[1] ?? 'C').toUpperCase()}${m[2] ?? ''}`;
  const suffix = m[3] ?? '';
  const mode: KeyMode =
    suffix === 'm' || suffix === 'min' || suffix === 'minor' ? 'minor' : 'major';
  return { tonic, mode };
}

/** Compact key name: 'Eb' (major) or 'C#m' (minor), ASCII accidentals. */
export function keyToString(key: Key): string {
  return `${key.tonic}${key.mode === 'minor' ? 'm' : ''}`;
}

/** Display key name: 'E♭', 'C♯m'. */
export function prettyKey(key: Key | string): string {
  return prettyNote(keyToString(parseKey(key)));
}

/** Standard name for a key with the given tonic pitch class (e.g. pc 1 major → 'Db'). */
export function standardKey(tonicPc: number, mode: KeyMode): Key {
  const list = mode === 'major' ? MAJOR_TONICS : MINOR_TONICS;
  return { tonic: list[mod12(tonicPc)] ?? 'C', mode };
}

/** Raises/lowers a note name by a semitone keeping its letter ('B' -1 → 'Bb', 'F#' -1 → 'F'). */
export function alterNote(name: string, alter: number): string {
  let n = name;
  if (alter < 0) n = n.endsWith('#') ? n.slice(0, -1) : `${n}b`;
  else if (alter > 0) n = n.endsWith('b') ? n.slice(0, -1) : `${n}#`;
  return n.includes('bb') || n.includes('##') ? Note.simplify(n) : n;
}
