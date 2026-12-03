/**
 * Pure transpose / label logic of F4 Kho bài (no React, no Dexie).
 */
import {
  keyToString,
  mod12,
  parseChordPro,
  parseKey,
  pitchClass,
  prettyKey,
  renderChordLabel,
  scaleDegreeOf,
  songChords,
  splitChordSymbol,
  standardKey,
  transpose,
  transposeKey,
  type Key,
  type ParseError,
  type SongLine,
} from '@/engine';
import type { SongChordItem, SongKeyOption, SongLabelMode } from './contract';

/** Offsets live in −11..11; stepping past ±11 wraps to 0 (a full octave = original key). */
export const MAX_OFFSET = 11;

/** Normalises any integer offset into −11..11 (±12 → 0). */
export function wrapOffset(n: number): number {
  const r = Math.trunc(n) % 12;
  return r === 0 ? 0 : r;
}

/** Shortest offset (−5..6) from one key's tonic to another's. */
export function offsetBetween(from: Key | string, to: Key | string): number {
  const d = mod12(pitchClass(parseKey(to).tonic) - pitchClass(parseKey(from).tonic));
  return d > 6 ? d - 12 : d;
}

/** Key heard after transposing `original` by `offset` (conventional spelling, same mode). */
export function targetKeyOf(original: Key | string, offset: number): Key {
  return transposeKey(original, wrapOffset(offset));
}

/** '+2', '−3' (U+2212), '0'. */
export function formatOffset(offset: number): string {
  if (offset > 0) return `+${offset}`;
  if (offset < 0) return `−${Math.abs(offset)}`;
  return '0';
}

/** True when two keys have the same tonic pitch class and mode. */
export function sameKey(a: Key | string, b: Key | string): boolean {
  const ka = parseKey(a);
  const kb = parseKey(b);
  return ka.mode === kb.mode && pitchClass(ka.tonic) === pitchClass(kb.tonic);
}

/**
 * Normalises a user-chosen key to the song's mode ('Eb' for an Am song → 'Ebm'), using the
 * conventional spelling. Returns null when unreadable.
 */
export function keyInMode(input: Key | string, mode: Key['mode']): Key | null {
  try {
    return standardKey(pitchClass(parseKey(input).tonic), mode);
  } catch {
    return null;
  }
}

/** The 12 keys (same mode as the original) with their offset from it (−5..6), C/Cm first. */
export function keyOptionsFor(original: Key | string): SongKeyOption[] {
  const k = parseKey(original);
  return Array.from({ length: 12 }, (_, pc) => {
    const key = standardKey(pc, k.mode);
    return {
      key: keyToString(key),
      label: prettyKey(key),
      offset: offsetBetween(k, key),
      isOriginal: pitchClass(key.tonic) === pitchClass(k.tonic),
    };
  });
}

/** Display label of a chord in a key for a label mode ('B♭m7' | '4m7' | 'iv7'). */
export function chordLabel(symbol: string, mode: SongLabelMode, key: Key | string): string {
  return renderChordLabel(symbol, mode, key);
}

/** Root degree of a chord in a key ('Am' in C → '6', 'Bb' → '♭7'); null for N.C./unknown. */
export function rootDegree(symbol: string, key: Key | string): string | null {
  const parts = splitChordSymbol(symbol);
  if (!parts) return null;
  let pc: number;
  try {
    pc = pitchClass(parts.root);
  } catch {
    return null;
  }
  const d = scaleDegreeOf(60 + pc, key);
  return d ? d.label.replace(/^b/, '♭').replace(/^#/, '♯') : null;
}

/**
 * Distinct degree labels of the song's chords (same label as the chord strip in 'degree'
 * mode, slash bass dropped) in first-appearance order, joined with '–' — e.g. in C:
 * C G Am F Fm E7 G/B → '1–5–6m–4–4m–37'. N.C./unreadable symbols are skipped. Empty string
 * when the song has no chord.
 */
export function degreeSummary(chords: readonly string[], key: Key | string): string {
  const out: string[] = [];
  for (const c of chords) {
    const parts = splitChordSymbol(c);
    if (!parts) continue;
    const label = renderChordLabel(parts.root + parts.suffix, 'degree', key);
    if (!out.includes(label)) out.push(label);
  }
  return out.join('–');
}

/** Everything the song view derives from (chordpro, original key, offset). */
export interface RenderedSong {
  /** Key the song is shown in. */
  key: Key;
  lines: SongLine[];
  /** Unique chord symbols (transposed, as spelled in `key`), first-appearance order. */
  chordSymbols: string[];
  /** Parse errors of the transposed text (normally the same as the source). */
  errors: ParseError[];
}

/** Transposes then parses: `parseChordPro(transpose(chordpro, offset, { key: target }))`. */
export function renderSong(
  chordpro: string,
  originalKey: Key | string,
  offset: number,
): RenderedSong {
  const key = targetKeyOf(originalKey, offset);
  const parsed = parseChordPro(transpose(chordpro, wrapOffset(offset), { key }));
  return { key, lines: parsed.lines, chordSymbols: songChords(parsed), errors: parsed.errors };
}

/** Unique chords of a rendered song with their labels (for the chord strip). */
export function chordItems(
  symbols: readonly string[],
  mode: SongLabelMode,
  key: Key | string,
): SongChordItem[] {
  return symbols.map((symbol) => ({
    symbol,
    label: chordLabel(symbol, mode, key),
    name: chordLabel(symbol, 'name', key),
  }));
}

/** Lowercase, accents removed, đ → d — for accent-insensitive Vietnamese search. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

/** Title (and artist) contains the query, ignoring case and Vietnamese accents. */
export function matchesQuery(title: string, artist: string | null, query: string): boolean {
  const q = normalizeSearch(query);
  if (q === '') return true;
  return normalizeSearch(`${title} ${artist ?? ''}`).includes(q);
}
