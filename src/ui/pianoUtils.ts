export interface PianoRange {
  low: number;
  high: number;
}

export const PIANO_RANGES = {
  61: { low: 36, high: 96 }, // C2–C7 (61 phím)
  76: { low: 28, high: 103 }, // E1–G7 (76 phím)
  88: { low: 21, high: 108 }, // A0–C8 (88 phím)
} as const satisfies Record<61 | 76 | 88, PianoRange>;

export const MIDDLE_C_MIDI = 60;

const NOTE_NAMES_FLAT = [
  'C',
  'D♭',
  'D',
  'E♭',
  'E',
  'F',
  'G♭',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
] as const;

const NOTE_NAMES_SHARP = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
] as const;

const DEGREE_LABELS = [
  '1',
  '♭2',
  '2',
  '♭3',
  '3',
  '4',
  '♯4',
  '5',
  '♭6',
  '6',
  '♭7',
  '7',
] as const;

const TONIC_TO_PC: Record<string, number> = {
  C: 0,
  'B#': 0,
  'B♯': 0,
  'C#': 1,
  'C♯': 1,
  Db: 1,
  'D♭': 1,
  D: 2,
  'D#': 3,
  'D♯': 3,
  Eb: 3,
  'E♭': 3,
  E: 4,
  Fb: 4,
  'F♭': 4,
  F: 5,
  'E#': 5,
  'E♯': 5,
  'F#': 6,
  'F♯': 6,
  Gb: 6,
  'G♭': 6,
  G: 7,
  'G#': 8,
  'G♯': 8,
  Ab: 8,
  'A♭': 8,
  A: 9,
  'A#': 10,
  'A♯': 10,
  Bb: 10,
  'B♭': 10,
  B: 11,
  Cb: 11,
  'C♭': 11,
};

const FLAT_TONICS = new Set([1, 3, 5, 8, 10]);

export function isBlackPitchClass(pitchClass: number): boolean {
  const pc = ((pitchClass % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function resolveTonicPitchClass(tonic?: number | string): number {
  if (typeof tonic === 'number' && Number.isFinite(tonic)) {
    return ((Math.round(tonic) % 12) + 12) % 12;
  }
  if (typeof tonic === 'string') {
    const trimmed = tonic.trim();
    const mapped = TONIC_TO_PC[trimmed];
    if (mapped !== undefined) return mapped;
  }
  return 0;
}

export function formatMidiNoteName(midi: number, tonic?: number | string): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const useFlats = tonic !== undefined ? FLAT_TONICS.has(resolveTonicPitchClass(tonic)) : true;
  const table = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const name = table[pc] ?? 'C';
  return `${name}${octave}`;
}

export function formatMidiPitchClass(midi: number, tonic?: number | string): string {
  const pc = ((midi % 12) + 12) % 12;
  const useFlats = tonic !== undefined ? FLAT_TONICS.has(resolveTonicPitchClass(tonic)) : true;
  const table = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  return table[pc] ?? 'C';
}

export function formatScaleDegree(midi: number, tonic?: number | string): string {
  const tonicPc = resolveTonicPitchClass(tonic);
  const interval = (((midi % 12) - tonicPc) % 12 + 12) % 12;
  return DEGREE_LABELS[interval] ?? '1';
}

export interface PianoKeyGeometry {
  midi: number;
  isBlack: boolean;
  x: number;
  width: number;
  height: number;
}

export const WHITE_KEY_WIDTH = 28;
export const WHITE_KEY_HEIGHT = 152;
export const BLACK_KEY_WIDTH = 17;
export const BLACK_KEY_HEIGHT = 94;

const BLACK_KEY_OPTICAL_OFFSET: Record<number, number> = {
  1: -1.5, // C# / Db
  3: 1.5, // D# / Eb
  6: -2, // F# / Gb
  8: 0, // G# / Ab
  10: 2, // A# / Bb
};

export function buildPianoLayout(low: number, high: number): {
  whiteKeys: PianoKeyGeometry[];
  blackKeys: PianoKeyGeometry[];
  totalWidth: number;
} {
  const safeLow = Math.max(0, Math.min(127, Math.floor(low)));
  const safeHigh = Math.max(safeLow, Math.min(127, Math.floor(high)));

  const whiteKeys: PianoKeyGeometry[] = [];
  const blackKeys: PianoKeyGeometry[] = [];

  let whiteIndex = 0;

  for (let midi = safeLow; midi <= safeHigh; midi += 1) {
    const pc = midi % 12;
    if (!isBlackPitchClass(pc)) {
      whiteKeys.push({
        midi,
        isBlack: false,
        x: whiteIndex * WHITE_KEY_WIDTH,
        width: WHITE_KEY_WIDTH,
        height: WHITE_KEY_HEIGHT,
      });
      whiteIndex += 1;
    }
  }

  const totalWidth = Math.max(whiteIndex, 1) * WHITE_KEY_WIDTH;

  let precedingWhites = 0;
  for (let midi = safeLow; midi <= safeHigh; midi += 1) {
    const pc = midi % 12;
    if (!isBlackPitchClass(pc)) {
      precedingWhites += 1;
    } else {
      const seamX = precedingWhites * WHITE_KEY_WIDTH;
      const opticalOffset = BLACK_KEY_OPTICAL_OFFSET[pc] ?? 0;
      const rawX = seamX - BLACK_KEY_WIDTH / 2 + opticalOffset;
      const clampedX = Math.max(0, Math.min(totalWidth - BLACK_KEY_WIDTH, rawX));
      blackKeys.push({
        midi,
        isBlack: true,
        x: clampedX,
        width: BLACK_KEY_WIDTH,
        height: BLACK_KEY_HEIGHT,
      });
    }
  }

  return { whiteKeys, blackKeys, totalWidth };
}
