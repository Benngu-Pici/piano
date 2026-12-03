import { parseChordSymbol, splitChordSymbol } from './chords';
import { keyToString, mod12, parseKey, pitchClass, spellPitchClass, standardKey } from './notes';
import type { Key, Spelling } from './types';

/** Transposes a note name (no octave) and spells the result. 0 semitones keeps the original name. */
export function transposeNote(name: string, semitones: number, spelling?: Spelling): string {
  if (mod12(semitones) === 0 && spelling === undefined) return name;
  return spellPitchClass(pitchClass(name) + semitones, spelling);
}

/** Transposes a chord symbol, keeping its suffix verbatim ('Bbm7/Ab' +2 → 'Cm7/Bb'). */
export function transposeChord(symbol: string, semitones: number, spelling?: Spelling): string {
  const parts = splitChordSymbol(symbol);
  if (!parts) return symbol;
  const root = transposeNote(parts.root, semitones, spelling);
  const bass = parts.bass ? `/${transposeNote(parts.bass, semitones, spelling)}` : '';
  return `${root}${parts.suffix}${bass}`;
}

/** Transposes a key to the conventional name of the new key (C +1 → Db, Am +1 → Bbm). */
export function transposeKey(key: Key | string, semitones: number): Key {
  const k = parseKey(key);
  return standardKey(pitchClass(k.tonic) + semitones, k.mode);
}

export interface TransposeOptions {
  /** Target key used for spelling. Overrides the `{key: …}` directive and inference. */
  key?: Key | string;
}

const CHORD_TOKEN = /\[([^\]]+)\]/g;
const KEY_DIRECTIVE = /\{\s*(key|k)\s*:\s*([^}]*?)\s*\}/i;
const CHORD_SUFFIX = /^[A-Za-z0-9#b+°øΔ(),/-]*$/;

function isChordToken(text: string): boolean {
  const parts = splitChordSymbol(text);
  return parts !== null && CHORD_SUFFIX.test(parts.suffix);
}

function sourceKey(chordPro: string): Key | null {
  const directive = KEY_DIRECTIVE.exec(chordPro);
  if (directive?.[2]) {
    try {
      return parseKey(directive[2]);
    } catch {
      // fall through to inference
    }
  }
  for (const m of chordPro.matchAll(CHORD_TOKEN)) {
    const p = parseChordSymbol(m[1] ?? '');
    if (p)
      return {
        tonic: p.root,
        mode: p.quality.startsWith('m') && !p.quality.startsWith('maj') ? 'minor' : 'major',
      };
  }
  return null;
}

/**
 * Transposes every `[Chord]` in a ChordPro text by `semitones`. Lyrics, directives and
 * non-chord brackets (e.g. `[N.C.]`) are left untouched, except `{key: X}` which is updated.
 * Spelling follows `opts.key`, else the transposed `{key:}` directive, else the key implied by
 * the first chord (songs usually start on the tonic). Output uses ASCII b/#.
 */
export function transpose(
  chordPro: string,
  semitones: number,
  opts: TransposeOptions = {},
): string {
  const src = sourceKey(chordPro);
  const target: Key | undefined = opts.key
    ? parseKey(opts.key)
    : src
      ? transposeKey(src, semitones)
      : undefined;
  if (mod12(semitones) === 0 && !opts.key) return chordPro;
  const out = chordPro.replace(CHORD_TOKEN, (whole, inner: string) =>
    isChordToken(inner) ? `[${transposeChord(inner, semitones, target)}]` : whole,
  );
  return out.replace(KEY_DIRECTIVE, (whole, name: string, value: string) => {
    try {
      const k = opts.key ? parseKey(opts.key) : transposeKey(value, semitones);
      return `{${name}: ${keyToString(k)}}`;
    } catch {
      return whole;
    }
  });
}
