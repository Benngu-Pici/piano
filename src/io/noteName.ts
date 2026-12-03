const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Tên nốt đơn giản để debug/hiển thị thô (60 → "C4"). Tên chuẩn theo tone dùng src/engine. */
export function midiToLabel(note: number): string {
  return `${NAMES[((note % 12) + 12) % 12] ?? '?'}${Math.floor(note / 12) - 1}`;
}
