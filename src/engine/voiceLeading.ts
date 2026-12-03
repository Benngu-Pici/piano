/**
 * Voice-leading helpers for the "nối hợp âm" exercise (T-120): movement cost between two
 * voicings, the smoothest right-hand voicing of the next chord, and grading of what was played.
 */
import { matchesTarget, parseChordSymbol, QUALITIES } from './chords';
import { mod12, pitchClass } from './notes';

/** Extra cost of a voice that appears or disappears (on top of its distance to the nearest note). */
export const EXTRA_NOTE_PENALTY = 2;

/** Default right-hand range for {@link optimalNextVoicing}: C4..C6. */
export const RIGHT_HAND_RANGE: readonly [number, number] = [60, 84];

/** Largest span (semitones) of a generated right-hand voicing. */
const MAX_SPAN = 12;

const uniqSorted = (xs: readonly number[]): number[] =>
  [...new Set(xs.filter((x) => Number.isFinite(x)))].sort((a, b) => a - b);

/**
 * Minimum total semitone movement from one voicing to another.
 *
 * Notes are de-duplicated and paired one-to-one so that the sum of |from − to| is minimal (in one
 * dimension the optimal pairing never crosses, solved by DP). When the sizes differ, each
 * unpaired note costs its distance to the nearest note of the other voicing plus
 * {@link EXTRA_NOTE_PENALTY} (a voice splitting or merging). If one side is empty, every note of
 * the other costs {@link EXTRA_NOTE_PENALTY}. C–E–G → B–D–G = 1 + 2 + 0 = 3.
 */
export function voiceLeadingCost(fromMidi: readonly number[], toMidi: readonly number[]): number {
  const a0 = uniqSorted(fromMidi);
  const b0 = uniqSorted(toMidi);
  if (a0.length === 0 || b0.length === 0) {
    return (a0.length + b0.length) * EXTRA_NOTE_PENALTY;
  }
  // a = smaller set, b = larger set.
  const [a, b] = a0.length <= b0.length ? [a0, b0] : [b0, a0];
  const nearest = (x: number): number => Math.min(...a.map((y) => Math.abs(x - y)));
  const pen = b.map((x) => nearest(x) + EXTRA_NOTE_PENALTY);
  // dp[i][j]: first i of a matched within first j of b.
  let prev: number[] = [0];
  for (let j = 1; j <= b.length; j++) prev.push((prev[j - 1] ?? 0) + (pen[j - 1] ?? 0));
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = Array.from({ length: b.length + 1 }, () => Infinity);
    for (let j = i; j <= b.length; j++) {
      const match = (prev[j - 1] ?? Infinity) + Math.abs((a[i - 1] ?? 0) - (b[j - 1] ?? 0));
      const skip = (cur[j - 1] ?? Infinity) + (pen[j - 1] ?? 0);
      cur[j] = Math.min(match, skip);
    }
    prev = cur;
  }
  return prev[b.length] ?? Infinity;
}

/** Sorted pitch classes (0..11) present in both voicings. */
export function commonTones(fromMidi: readonly number[], toMidi: readonly number[]): number[] {
  const to = new Set(toMidi.map(mod12));
  return [...new Set(fromMidi.map(mod12))].filter((pc) => to.has(pc)).sort((x, y) => x - y);
}

/** Notes of `from` held at exactly the same key in `to` (MIDI numbers, sorted). */
export function heldNotes(fromMidi: readonly number[], toMidi: readonly number[]): number[] {
  const to = new Set(toMidi);
  return uniqSorted(fromMidi).filter((n) => to.has(n));
}

/**
 * Pitch classes a right hand plays for a chord: the chord tones without the slash bass (the
 * left hand plays it). Chords with more than 4 tones drop the perfect 5th, then keep the first
 * four (root, 3rd, 7th, 9th). Throws on unknown symbols.
 */
export function rightHandPitchClasses(chordSymbol: string): number[] {
  const p = parseChordSymbol(chordSymbol);
  if (!p) throw new Error(`Unknown chord symbol: "${chordSymbol}"`);
  let semis = QUALITIES[p.quality].semitones.map(mod12);
  if (semis.length > 4) semis = semis.filter((s) => s !== 7);
  const rootPc = pitchClass(p.root);
  return [...new Set(semis.slice(0, 4).map((s) => mod12(rootPc + s)))];
}

/** Every voicing with each pitch class exactly once inside [lo, hi] and span ≤ MAX_SPAN. */
function allVoicings(pcs: readonly number[], lo: number, hi: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (k: number): void => {
    if (k === pcs.length) {
      const s = [...cur].sort((x, y) => x - y);
      if ((s[s.length - 1] ?? 0) - (s[0] ?? 0) <= MAX_SPAN) out.push(s);
      return;
    }
    const pc = pcs[k] ?? 0;
    for (let n = lo + mod12(pc - lo); n <= hi; n += 12) {
      cur.push(n);
      rec(k + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}

/**
 * Smoothest right-hand voicing (3–4 notes: every chord tone once, see
 * {@link rightHandPitchClasses}, span ≤ an octave, inside `range`, default C4..C6) of
 * `chordSymbol` after `fromMidi`. Ranking: lowest {@link voiceLeadingCost}, then most notes held
 * at the same key (common tones kept), then closest to the middle of the range, then lowest.
 * With an empty `fromMidi` it returns the voicing closest to the middle of the range.
 * Throws on unknown symbols or when no voicing fits the range.
 */
export function optimalNextVoicing(
  fromMidi: readonly number[],
  chordSymbol: string,
  range: readonly [number, number] = RIGHT_HAND_RANGE,
): number[] {
  return bestVoicing(fromMidi, chordSymbol, range, () => true);
}

/**
 * The voicing {@link gradeVoiceLeading} compares against: smoothest right hand of `chordSymbol`
 * after `prevRight`, searched in {@link rightHandRangeAfter} and limited to voicings that
 * {@link splitHands} reads entirely as right hand. Use it for "gợi ý thế bấm" so hint and grade agree.
 * With an empty `prevRight` it falls back to {@link optimalNextVoicing} (centred in C4..C6).
 */
export function suggestNextVoicing(
  prevRight: readonly number[],
  chordSymbol: string,
  opts: Omit<SplitHandsOptions, 'prevRight'> = {},
): number[] {
  if (prevRight.length === 0) return optimalNextVoicing([], chordSymbol);
  const ctx: SplitHandsOptions = { ...opts, prevRight };
  return bestVoicing(
    prevRight,
    chordSymbol,
    rightHandRangeAfter(prevRight, opts),
    (v) => splitHands(v, ctx).left.length === 0,
  );
}

/** {@link optimalNextVoicing} restricted to voicings accepted by `accept`. */
function bestVoicing(
  fromMidi: readonly number[],
  chordSymbol: string,
  range: readonly [number, number],
  accept: (v: readonly number[]) => boolean,
): number[] {
  const pcs = rightHandPitchClasses(chordSymbol);
  const [lo, hi] = range;
  const centre = (lo + hi) / 2;
  let best: number[] | null = null;
  let bestKey: number[] = [];
  for (const v of allVoicings(pcs, lo, hi)) {
    if (!accept(v)) continue;
    const mean = v.reduce((s, x) => s + x, 0) / v.length;
    const key = [
      fromMidi.length === 0 ? 0 : voiceLeadingCost(fromMidi, v),
      -heldNotes(fromMidi, v).length,
      Math.abs(mean - centre),
      v[0] ?? 0,
    ];
    if (best === null || lexLess(key, bestKey)) {
      best = v;
      bestKey = key;
    }
  }
  if (best === null) throw new Error(`No voicing of "${chordSymbol}" fits ${lo}..${hi}`);
  return best;
}

function lexLess(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (Math.abs(x - y) > 1e-9) return x < y;
  }
  return false;
}

export interface HandSplit {
  left: number[];
  right: number[];
}

export interface SplitHandsOptions {
  /** Anchor of the right hand when there is no context. Default 60 (C4). */
  splitPoint?: number;
  /**
   * Right hand of the previous chord (context). When given, the anchor follows it down:
   * anchor = min(splitPoint, lowest previous right-hand note).
   */
  prevRight?: readonly number[];
}

/** How far (semitones) the right hand may reach below its anchor (a perfect 4th). */
export const RIGHT_HAND_REACH = 5;

/**
 * Lowest note the right hand may play: `min(splitPoint, prevRight[0]) − RIGHT_HAND_REACH`
 * (G3 without context). Shared by {@link splitHands} and the optimal voicing of
 * {@link gradeVoiceLeading}, so both use the same boundary.
 */
export function rightHandFloor(opts: SplitHandsOptions = {}): number {
  return handAnchor(opts) - RIGHT_HAND_REACH;
}

function handAnchor(opts: SplitHandsOptions): number {
  const split = opts.splitPoint ?? 60;
  const prev = uniqSorted(opts.prevRight ?? []);
  return Math.min(split, prev[0] ?? split);
}

/**
 * Range searched for the optimal right-hand voicing after `prevRight` (as in
 * {@link gradeVoiceLeading}): from {@link rightHandFloor} up to max(C6, top of prevRight + 12).
 */
export function rightHandRangeAfter(
  prevRight: readonly number[],
  opts: Omit<SplitHandsOptions, 'prevRight'> = {},
): [number, number] {
  const prev = uniqSorted(prevRight);
  const top = prev[prev.length - 1];
  const hi = top === undefined ? RIGHT_HAND_RANGE[1] : Math.max(RIGHT_HAND_RANGE[1], top + 12);
  return [rightHandFloor({ ...opts, prevRight: prev }), hi];
}

/**
 * Separates the hands of a played chord (sorted, de-duplicated). Let anchor =
 * min(splitPoint (C4), lowest note of `prevRight` if given) and floor = anchor − 5 (a 4th).
 * Peeling from the bottom, the lowest note goes to the left hand while any holds:
 * 1. it lies below floor;
 * 2. it lies **more than an octave** (> 12 semitones) below the next note (a bass above C4);
 * 3. it lies below anchor and a 5th or more (≥ 7 semitones) below the next note.
 * So B3–D4–G4 or A3–C4–E4 stay one right hand, while C3 + C4–E4–G4 is split.
 * If no note reaches the anchor (everything played low), only rule 2 is applied, so a right hand
 * played low is still recognised. The right hand always keeps at least one note.
 */
export function splitHands(notes: readonly number[], opts: SplitHandsOptions = {}): HandSplit {
  const all = uniqSorted(notes);
  const anchor = handAnchor(opts);
  const floor = anchor - RIGHT_HAND_REACH;
  const lowOnly = all.every((n) => n < anchor);
  let i = 0;
  while (i < all.length - 1) {
    const n0 = all[i] ?? 0;
    const gap = (all[i + 1] ?? 0) - n0;
    const isLeft = lowOnly ? gap > 12 : n0 < floor || gap > 12 || (n0 < anchor && gap >= 7);
    if (!isLeft) break;
    i++;
  }
  return { left: all.slice(0, i), right: all.slice(i) };
}

export type VoiceLeadingVerdict = 'smooth' | 'ok' | 'jumpy';

export interface VoiceLeadingGrade {
  /** Both hands together form the chord (slash bass lowest; 5th of 7th chords optional). */
  chordOk: boolean;
  /** Right-hand {@link voiceLeadingCost} from the previous chord. */
  cost: number;
  /** Cost of {@link optimalNextVoicing} from the previous right hand. */
  optimalCost: number;
  /** max(0, cost − optimalCost). */
  extraMovement: number;
  /** Common tones held at the same key by the right hand. */
  keptCommonTones: number;
  /** Pitch classes of the previous right hand that are also right-hand tones of the new chord. */
  possibleCommonTones: number;
  verdict: VoiceLeadingVerdict;
}

/**
 * Grades how a chord change was played, looking at the right hand only. The previous chord is
 * split by {@link splitHands} without context, the new one with the previous right hand as
 * context; the optimal voicing is searched in {@link rightHandRangeAfter} among voicings that
 * {@link splitHands} reads entirely as right hand, so it is always a playable comparison. Verdict: 'smooth' when extraMovement ≤ 2 and at least as many common
 * tones are held as in the optimal voicing; 'ok' when extraMovement ≤ 6; otherwise 'jumpy'.
 * With no previous right hand everything is 0 and the verdict 'smooth'. A wrong chord does not
 * change the verdict — check `chordOk`. Throws on unknown symbols.
 */
export function gradeVoiceLeading(
  prevPlayed: readonly number[],
  played: readonly number[],
  chordSymbol: string,
  opts: SplitHandsOptions = {},
): VoiceLeadingGrade {
  const prev = splitHands(prevPlayed, opts).right;
  const ctx: SplitHandsOptions = { ...opts, prevRight: prev };
  const cur = splitHands(played, ctx).right;
  const chordOk =
    played.length > 0 && matchesTarget(played, { symbol: chordSymbol }, { allowOmit5: true }).ok;
  const rhPcs = rightHandPitchClasses(chordSymbol);
  const possible = commonTones(prev, rhPcs);
  if (prev.length === 0) {
    return {
      chordOk,
      cost: 0,
      optimalCost: 0,
      extraMovement: 0,
      keptCommonTones: 0,
      possibleCommonTones: possible.length,
      verdict: 'smooth',
    };
  }
  const best = bestVoicing(
    prev,
    chordSymbol,
    rightHandRangeAfter(prev, opts),
    (v) => splitHands(v, ctx).left.length === 0,
  );
  const cost = voiceLeadingCost(prev, cur);
  const optimalCost = voiceLeadingCost(prev, best);
  const extraMovement = Math.max(0, cost - optimalCost);
  const keptOf = (v: readonly number[]): number =>
    heldNotes(prev, v).filter((n) => possible.includes(mod12(n))).length;
  const kept = keptOf(cur);
  const verdict: VoiceLeadingVerdict =
    extraMovement <= 2 && kept >= keptOf(best) ? 'smooth' : extraMovement <= 6 ? 'ok' : 'jumpy';
  return {
    chordOk,
    cost,
    optimalCost,
    extraMovement,
    keptCommonTones: kept,
    possibleCommonTones: possible.length,
    verdict,
  };
}
