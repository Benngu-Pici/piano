import { chordPitchClasses, parseChordSymbol, prettyChord } from './chords';
import { toDegree, toRoman } from './degrees';
import { keyScale, MAJOR_TONICS, mod12, parseKey, pitchClass } from './notes';
import type { ChordQuality, Key } from './types';

/** Metadata collected from `{title:}`, `{artist:}`, `{key:}`, `{tempo:}`, `{capo:}`, `{time:}`, `{comment:}`. */
export interface SongMeta {
  title?: string;
  subtitle?: string;
  artist?: string;
  key?: Key;
  tempo?: number;
  capo?: number;
  time?: string;
  comment: string[];
}

/** A chord placed above the text that follows it. `chord` is null for text before the first chord. */
export interface LyricSegment {
  chord: string | null;
  text: string;
}

export type SectionType = 'chorus' | 'verse' | 'bridge' | 'comment';

export type SongLine =
  | { kind: 'lyric'; segments: LyricSegment[] }
  | { kind: 'directive'; name: string; value: string }
  | { kind: 'section'; label: string; section: SectionType }
  | { kind: 'empty' };

export type ParseErrorReason = 'unclosed-bracket' | 'unknown-chord' | 'bad-directive';

export interface ParseError {
  /** 1-based source line number. */
  line: number;
  reason: ParseErrorReason;
  /** Offending text (the chord token or directive). */
  text: string;
}

export interface ParsedSong {
  meta: SongMeta;
  lines: SongLine[];
  errors: ParseError[];
}

export type ChordLabelMode = 'name' | 'degree' | 'roman';

/** Canonical directive names for the short aliases. */
const DIRECTIVE_ALIASES: Readonly<Record<string, string>> = {
  t: 'title',
  st: 'subtitle',
  k: 'key',
  c: 'comment',
  ci: 'comment_italic',
  cb: 'comment_box',
  soc: 'start_of_chorus',
  eoc: 'end_of_chorus',
  sov: 'start_of_verse',
  eov: 'end_of_verse',
  sob: 'start_of_bridge',
  eob: 'end_of_bridge',
  sot: 'start_of_tab',
  eot: 'end_of_tab',
};

const SECTION_STARTS: Readonly<Record<string, { section: SectionType; label: string }>> = {
  start_of_chorus: { section: 'chorus', label: 'Điệp khúc' },
  start_of_verse: { section: 'verse', label: 'Phiên khúc' },
  start_of_bridge: { section: 'bridge', label: 'Cầu nối' },
};

const COMMENT_DIRECTIVES = new Set(['comment', 'comment_italic', 'comment_box']);

const NO_CHORD = new Set(['N.C.', 'N.C', 'NC']);

/** True for the "no chord" tokens `N.C.`, `N.C`, `NC`. */
export function isNoChord(token: string): boolean {
  return NO_CHORD.has(token.trim());
}

const DIRECTIVE_LINE = /^\s*\{(.*)\}\s*$/;
const DIRECTIVE_BODY = /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*(?::\s*(.*?))?\s*$/;

function positiveInt(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

/**
 * Parses a ChordPro song. Never throws: problems are reported in `errors` and the offending text
 * is kept (unknown chords stay in their segment; an unclosed `[` is kept as lyric text).
 * Lines starting with `#` are ChordPro comments and are skipped. Section labels default to
 * Vietnamese names ('Điệp khúc', 'Phiên khúc', 'Cầu nối') when the directive has no value.
 */
export function parseChordPro(text: string): ParsedSong {
  const meta: SongMeta = { comment: [] };
  const lines: SongLine[] = [];
  const errors: ParseError[] = [];
  const source = text.split(/\r\n|\r|\n/);
  if (source.length > 1 && source[source.length - 1] === '') source.pop();

  source.forEach((raw, index) => {
    const lineNo = index + 1;
    const trimmed = raw.trim();
    if (trimmed === '') {
      lines.push({ kind: 'empty' });
      return;
    }
    if (trimmed.startsWith('#')) return;
    if (trimmed.startsWith('{')) {
      const line = parseDirective(trimmed, lineNo, meta, errors);
      if (line) {
        lines.push(line);
        return;
      }
    }
    lines.push({ kind: 'lyric', segments: parseLyric(raw, lineNo, errors) });
  });
  return { meta, lines, errors };
}

/** Returns null when the line is not a well-formed directive (an error has been recorded). */
function parseDirective(
  trimmed: string,
  line: number,
  meta: SongMeta,
  errors: ParseError[],
): SongLine | null {
  const body = DIRECTIVE_LINE.exec(trimmed)?.[1];
  const m = body === undefined ? null : DIRECTIVE_BODY.exec(body);
  if (!m || m[1] === undefined) {
    errors.push({ line, reason: 'bad-directive', text: trimmed });
    return null;
  }
  const lower = m[1].toLowerCase();
  const name = DIRECTIVE_ALIASES[lower] ?? lower;
  const value = m[2] ?? '';
  const bad = (): void => {
    errors.push({ line, reason: 'bad-directive', text: trimmed });
  };

  const start = SECTION_STARTS[name];
  if (start) return { kind: 'section', section: start.section, label: value || start.label };
  if (COMMENT_DIRECTIVES.has(name)) {
    meta.comment.push(value);
    return { kind: 'section', section: 'comment', label: value };
  }
  switch (name) {
    case 'title':
    case 'subtitle':
    case 'artist':
    case 'time':
      if (value) meta[name] = value;
      else bad();
      break;
    case 'key':
      try {
        meta.key = parseKey(value);
      } catch {
        bad();
      }
      break;
    case 'tempo':
    case 'capo': {
      const n = positiveInt(value);
      if (n === null && !(name === 'capo' && value === '0')) bad();
      else meta[name] = n ?? 0;
      break;
    }
  }
  return { kind: 'directive', name, value };
}

function checkChord(token: string, line: number, errors: ParseError[]): void {
  if (isNoChord(token) || parseChordSymbol(token)) return;
  errors.push({ line, reason: 'unknown-chord', text: token });
}

function parseLyric(raw: string, line: number, errors: ParseError[]): LyricSegment[] {
  const segments: LyricSegment[] = [];
  let cur: LyricSegment = { chord: null, text: '' };
  let i = 0;
  while (i < raw.length) {
    const open = raw.indexOf('[', i);
    if (open === -1) {
      cur.text += raw.slice(i);
      break;
    }
    cur.text += raw.slice(i, open);
    const close = raw.indexOf(']', open + 1);
    if (close === -1) {
      errors.push({ line, reason: 'unclosed-bracket', text: raw.slice(open) });
      cur.text += raw.slice(open);
      break;
    }
    const token = raw.slice(open + 1, close).trim();
    checkChord(token, line, errors);
    if (cur.chord !== null || cur.text !== '') segments.push(cur);
    cur = { chord: token, text: '' };
    i = close + 1;
  }
  if (cur.chord !== null || cur.text !== '' || segments.length === 0) segments.push(cur);
  return segments;
}

/** Every valid chord occurrence of a parsed song in order (N.C. and unknown chords skipped). */
function chordOccurrences(parsed: ParsedSong): string[] {
  const out: string[] = [];
  for (const line of parsed.lines) {
    if (line.kind !== 'lyric') continue;
    for (const seg of line.segments) {
      if (seg.chord !== null && !isNoChord(seg.chord) && parseChordSymbol(seg.chord))
        out.push(seg.chord);
    }
  }
  return out;
}

/** Unique chord symbols of a song in first-appearance order, as written. Skips N.C. and unknowns. */
export function songChords(parsed: ParsedSong): string[] {
  return [...new Set(chordOccurrences(parsed))];
}

const MINORISH: readonly ChordQuality[] = ['m', 'm6', 'm7', 'madd9', 'm9', 'mMaj7', 'm11'];
const MAJORISH: readonly ChordQuality[] = [
  '',
  '6',
  '7',
  'maj7',
  'add9',
  '9',
  'maj9',
  '6/9',
  'add11',
  'maj7#11',
];

/**
 * Best-guess key of a chord sequence (pass every occurrence in order for best results).
 * Scores the 24 keys by how many chord tones fit the scale, with bonuses for the tonic chord
 * (especially as first / last chord) and for a dominant chord on degree 5. Unknown symbols
 * are ignored. Ties prefer major, then C, Db, D… Returns C major for an empty input.
 */
export function detectKey(chords: readonly string[]): Key {
  const parsed = chords.flatMap((c) => {
    const p = parseChordSymbol(c);
    return p ? [{ rootPc: pitchClass(p.root), quality: p.quality, pcs: chordPitchClasses(c) }] : [];
  });
  let best: Key = { tonic: 'C', mode: 'major' };
  let bestScore = -Infinity;
  for (const mode of ['major', 'minor'] as const) {
    for (const tonic of MAJOR_TONICS) {
      const key: Key = { tonic, mode };
      const tonicPc = pitchClass(tonic);
      const scale = new Set(keyScale(key).map(pitchClass));
      const family = mode === 'major' ? MAJORISH : MINORISH;
      let score = 0;
      parsed.forEach((c, i) => {
        for (const pc of c.pcs) score += scale.has(pc) ? 1 : -1;
        if (c.rootPc === tonicPc && family.includes(c.quality)) {
          score += 2;
          if (i === 0) score += 3;
          if (i === parsed.length - 1) score += 3;
        }
        if (c.rootPc === mod12(tonicPc + 7) && (c.quality === '' || c.quality === '7')) score += 1;
      });
      if (score > bestScore) {
        bestScore = score;
        best = key;
      }
    }
  }
  return best;
}

/** Key of a parsed song: its `{key:}` directive, else {@link detectKey} on its chords. */
export function songKey(parsed: ParsedSong): Key {
  return parsed.meta.key ?? detectKey(chordOccurrences(parsed));
}

function prettyLabel(label: string): string {
  return label.replace(/b(?=[1-9IV])/g, '♭').replace(/#(?=[1-9IV])/g, '♯');
}

/**
 * Display string of a chord: 'name' → 'B♭m7', 'degree' → '4m7' / '♭7', 'roman' → 'IV' / '♭VII'.
 * N.C. and unknown chords are returned unchanged (prettified for 'name').
 */
export function renderChordLabel(symbol: string, mode: ChordLabelMode, key: Key | string): string {
  if (isNoChord(symbol)) return symbol.trim();
  if (mode === 'name' || !parseChordSymbol(symbol)) return prettyChord(symbol);
  return prettyLabel(mode === 'degree' ? toDegree(symbol, key) : toRoman(symbol, key));
}
