import { KEY_NAMES, strings, t, type ChordQuality, type KeyName } from '@/content';
import {
  buildSymbol,
  chordNotes,
  chordToMidi,
  mod12,
  pitchClass,
  prettyChord,
  prettyNote,
  spellPitchClass,
  type ChordQuality as EngineQuality,
} from '@/engine';
import { chordItem } from '../shared/adaptive';
import type {
  ChordDrillConfig,
  ChordDrillPrompt,
  DrillGradingMode,
  DrillInversion,
} from './contract';

/** Content quality id → engine suffix. */
export const ENGINE_QUALITY: Readonly<Record<ChordQuality, EngineQuality>> = {
  major: '',
  minor: 'm',
  '7': '7',
  maj7: 'maj7',
  m7: 'm7',
  sus4: 'sus4',
  add9: 'add9',
};

/** Inversions drilled for each quality (see ChordDrillConfig docs). */
export const ALLOWED_INVERSIONS: Readonly<Record<ChordQuality, readonly DrillInversion[]>> = {
  major: [0, 1, 2],
  minor: [0, 1, 2],
  '7': [0, 1, 2, 3],
  maj7: [0, 1, 2, 3],
  m7: [0, 1, 2, 3],
  sus4: [0],
  add9: [0],
};

/** Selected inversions that apply to `quality`; falls back to root position. */
export function inversionsFor(
  quality: ChordQuality,
  selected: readonly DrillInversion[],
): DrillInversion[] {
  const allowed = ALLOWED_INVERSIONS[quality];
  const picked = allowed.filter((i) => selected.includes(i));
  return picked.length > 0 ? picked : [0];
}

export interface DrillCombo {
  root: KeyName;
  quality: ChordQuality;
  inversion: DrillInversion;
}

/** Qualities with a minor third whose roots come from `config.minorRoots` (T-125). */
export const MINOR_FAMILY_QUALITIES: readonly ChordQuality[] = ['minor', 'm7'];

/** Roots used for `quality`: `minorRoots` for minor / m7 when given, else `keys`. */
export function rootsFor(
  config: Pick<ChordDrillConfig, 'keys' | 'minorRoots'>,
  quality: ChordQuality,
): KeyName[] {
  const roots =
    MINOR_FAMILY_QUALITIES.includes(quality) && config.minorRoots !== undefined
      ? config.minorRoots
      : config.keys;
  return [...new Set(roots)];
}

/**
 * Every (root, quality, inversion) the config can produce (deduplicated). Minor-family chords
 * (minor, m7) take their roots from `minorRoots` when it is set (T-125), e.g. keys C G F D B♭ A
 * + minorRoots A E D B G F♯ → Am Em Dm Bm Gm F♯m (not Cm Gm Fm…).
 */
export function drillCombos(config: ChordDrillConfig): DrillCombo[] {
  const out: DrillCombo[] = [];
  const qualities = [...new Set(config.qualities)];
  if (config.inversions.length === 0) return out;
  // root-major order (stable prompt order for seeded tests); minorRoots extend the root list
  const roots = [...new Set([...config.keys, ...(config.minorRoots ?? [])])];
  for (const root of roots)
    for (const quality of qualities) {
      if (!rootsFor(config, quality).includes(root)) continue;
      for (const inversion of inversionsFor(quality, config.inversions))
        out.push({ root, quality, inversion });
    }
  return out;
}

/** Lowest note of the reference voicing stays at or below this (≈ D4). */
const VOICING_CEILING = 62;

/** Spelling family for notes outside the chord (sharp roots → sharps). */
export function spellingFor(root: string): 'flat' | 'sharp' {
  return root.includes('#') ? 'sharp' : 'flat';
}

/** Names a pitch class the way the chord spells it (chord tones) or by the root's family. */
export function makePcNamer(symbol: string, root: string): (pc: number) => string {
  const byPc = new Map<number, string>();
  for (const n of chordNotes(symbol)) byPc.set(pitchClass(n), n);
  const family = spellingFor(root);
  return (pc) => prettyNote(byPc.get(mod12(pc)) ?? spellPitchClass(mod12(pc), family));
}

/** Builds the full prompt for one combo. */
export function buildPrompt(combo: DrillCombo, id: string): ChordDrillPrompt {
  const symbol = buildSymbol(combo.root, ENGINE_QUALITY[combo.quality], null);
  let midi = chordToMidi(symbol, combo.inversion, 4);
  while (Math.min(...midi) > VOICING_CEILING) midi = midi.map((n) => n - 12);
  const display = prettyChord(symbol);
  const inversionLabel = strings.theory.inversions[combo.inversion];
  const name = makePcNamer(symbol, combo.root);
  return {
    id,
    symbol,
    display,
    root: combo.root,
    quality: combo.quality,
    inversion: combo.inversion,
    inversionLabel,
    fullLabel:
      combo.inversion === 0
        ? display
        : t(strings.drill.promptInversion, { chord: display, inversion: inversionLabel }),
    targetMidi: midi,
    noteNames: midi.map(name),
  };
}

/** Mastery item key of a combo (`chord:<key>:<quality>:<inv>`, T-103). */
export function comboItem(c: DrillCombo): string {
  return chordItem(c.root, c.quality, c.inversion);
}

/** Config actually drilled: mic (chroma) grading cannot check inversions → root position only. */
export function effectiveDrillConfig(
  config: ChordDrillConfig,
  gradingMode: DrillGradingMode,
): ChordDrillConfig {
  return gradingMode === 'chroma' ? { ...config, inversions: [0] } : config;
}

let promptCounter = 0;
const defaultId = () => `p${Date.now().toString(36)}-${(promptCounter++).toString(36)}`;

/**
 * Picks the next prompt at random, never repeating the previous chord immediately when the
 * config offers an alternative (prefers a different symbol, then a different inversion).
 * Returns null when the config yields nothing.
 * @param rng returns [0, 1)
 */
export function nextPrompt(
  config: ChordDrillConfig,
  rng: () => number = Math.random,
  prev: Pick<ChordDrillPrompt, 'symbol' | 'inversion'> | null = null,
  makeId: () => string = defaultId,
  /** Chooses among the candidate combos (adaptive pick, T-103); default uniform with `rng`. */
  pick?: (pool: readonly DrillCombo[]) => DrillCombo | null,
): ChordDrillPrompt | null {
  const all = drillCombos(config);
  if (all.length === 0) return null;
  let pool = all;
  if (prev) {
    const sym = (c: DrillCombo) => buildSymbol(c.root, ENGINE_QUALITY[c.quality], null);
    const otherChord = all.filter((c) => sym(c) !== prev.symbol);
    const otherVoicing = all.filter(
      (c) => sym(c) !== prev.symbol || c.inversion !== prev.inversion,
    );
    pool = otherChord.length > 0 ? otherChord : otherVoicing.length > 0 ? otherVoicing : all;
  }
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  const combo = (pick ? pick(pool) : null) ?? pool[idx] ?? all[0];
  return combo ? buildPrompt(combo, makeId()) : null;
}

/** Default drill config (preferred keys from settings, else all 12 roots). */
export function defaultChordDrillConfig(preferredKeys: readonly KeyName[] = []): ChordDrillConfig {
  return {
    keys: preferredKeys.length > 0 ? [...preferredKeys] : [...KEY_NAMES],
    qualities: ['major', 'minor'],
    inversions: [0, 1, 2],
    count: 20,
  };
}
