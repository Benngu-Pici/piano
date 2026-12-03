import { buildSymbol, parseChordSymbol, voiceProgression } from '@/engine';

export interface QuizVoicing {
  /** Notes per chord (bass first when `bass`), ascending. */
  voicings: number[][];
  /** One bass note per chord (root, or the slash bass), for "Chỉ nghe bass". */
  bassLine: number[];
}

/** Chord symbol without its slash bass ('G/B' → 'G'). */
export function upperSymbol(symbol: string): string {
  const p = parseChordSymbol(symbol);
  if (!p) throw new Error(`Unknown chord symbol: "${symbol}"`);
  return buildSymbol(p.root, p.quality, null);
}

/**
 * Playback voicings via the engine's `voiceProgression` (smooth voice leading around C4). The bass
 * line always comes from the bass-voiced version so "Chỉ nghe bass" works with `bass: false` too.
 */
export function voiceQuizProgression(
  chords: readonly string[],
  opts: { bass: boolean },
): QuizVoicing {
  const withBass = voiceProgression(chords, { bass: true });
  const bassLine = withBass.map((v) => v[0] ?? 0);
  return { voicings: opts.bass ? withBass : voiceProgression(chords, { bass: false }), bassLine };
}
