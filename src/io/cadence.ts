export type Mode = 'major' | 'minor';

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C", "Eb", "F#", "B♭", "c#" → pitch class 0–11. null nếu không đọc được. */
export function parseTonicPc(name: string): number | null {
  const m = /^\s*([A-Ga-g])([#b♯♭x]*)\s*$/.exec(name);
  if (!m) return null;
  const letter = m[1];
  if (letter === undefined) return null;
  let pc = LETTER_PC[letter.toUpperCase()];
  if (pc === undefined) return null;
  for (const ch of m[2] ?? '') {
    if (ch === '#' || ch === '♯') pc += 1;
    else if (ch === 'x') pc += 2;
    else pc -= 1;
  }
  return ((pc % 12) + 12) % 12;
}

// Bè trên (3 giọng) cho tone C, dẫn giọng gần: I(C E G) – IV(C F A) – V(B D G) – I.
const UPPER_MAJOR = [
  [60, 64, 67],
  [60, 65, 69],
  [59, 62, 67],
  [60, 64, 67],
];
// Thứ (hòa âm): i(C Eb G) – iv(C F Ab) – V(B D G) – i.
const UPPER_MINOR = [
  [60, 63, 67],
  [60, 65, 68],
  [59, 62, 67],
  [60, 63, 67],
];
// Bậc gốc của bass (nửa cung so với chủ âm): I IV V I.
const BASS_DEGREES = [0, 5, 7, 0];
const BASS_LOW = 40; // E2
const BASS_HIGH = 52; // E3

/**
 * Voicing I–IV–V–I (hoặc i–iv–V–i) cho chủ âm `tonicPc` (0–11).
 * Bè trên quanh C4 (từ F3 tới E5), bass một nốt trong khoảng E2–E3.
 * Mỗi hợp âm: [bass, ...bè trên], tăng dần.
 */
export function cadenceVoicings(tonicPc: number, mode: Mode = 'major'): number[][] {
  const pc = ((Math.round(tonicPc) % 12) + 12) % 12;
  const shift = pc <= 6 ? pc : pc - 12; // giữ bè trên gần C4
  const upper = mode === 'minor' ? UPPER_MINOR : UPPER_MAJOR;
  return upper.map((chord, i) => {
    let bass = 48 + pc + (BASS_DEGREES[i] ?? 0);
    while (bass > BASS_HIGH) bass -= 12;
    while (bass < BASS_LOW) bass += 12;
    return [bass, ...chord.map((n) => n + shift)];
  });
}
