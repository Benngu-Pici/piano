import type { Progression } from './schemas';

/**
 * Kho vòng hòa âm theo bậc (giọng trưởng).
 * Quy ước chuỗi bậc: xem DEGREE_REGEX trong schemas.ts. Hợp âm thứ luôn ghi rõ hậu tố "m".
 */
export const progressions: readonly Progression[] = [
  {
    id: 'p-1-5-6-4',
    name: 'Vòng 1–5–6–4',
    label: '1–5–6–4',
    degrees: ['1', '5', '6m', '4'],
    exampleInC: 'C G Am F',
    description:
      'Vòng "quốc dân" của pop/ballad: sáng, dễ hát. Nghe bass đi 1 → 5 → 6 → 4, hợp âm thứ duy nhất rơi vào ô thứ ba.',
    quizable: true,
    difficulty: 1,
    tags: ['pop', 'ballad', 'cơ bản'],
  },
  {
    id: 'p-6-4-1-5',
    name: 'Vòng 6–4–1–5',
    label: '6–4–1–5',
    degrees: ['6m', '4', '1', '5'],
    exampleInC: 'Am F C G',
    description:
      'Cùng bốn hợp âm với 1–5–6–4 nhưng mở đầu bằng hợp âm thứ nên buồn hơn. Hay dùng cho điệp khúc ballad da diết.',
    quizable: true,
    difficulty: 1,
    tags: ['ballad', 'cơ bản'],
  },
  {
    id: 'p-1-6-4-5',
    name: 'Vòng 1–6–4–5',
    label: '1–6–4–5',
    degrees: ['1', '6m', '4', '5'],
    exampleInC: 'C Am F G',
    description:
      'Vòng thập niên 50–60, rất hợp nhạc 8x-9x. Bậc 5 ở cuối kéo mạnh về lại bậc 1 khi lặp vòng.',
    quizable: true,
    difficulty: 1,
    tags: ['8x-9x', 'cơ bản'],
  },
  {
    id: 'p-1-6-2-5',
    name: 'Vòng 1–6–2–5',
    label: '1–6–2–5',
    degrees: ['1', '6m', '2m', '5'],
    exampleInC: 'C Am Dm G',
    description:
      'Biến thể của 1–6–4–5: thay bậc 4 bằng 2m (cùng chức năng hạ át). Nghe mềm hơn, bass đi theo quãng 4/5 rất rõ.',
    quizable: true,
    difficulty: 1,
    tags: ['8x-9x', 'cơ bản'],
  },
  {
    id: 'p-4-5-3-6',
    name: 'Vòng 4–5–3–6',
    label: '4–5–3–6',
    degrees: ['4', '5', '3m', '6m'],
    exampleInC: 'F G Em Am',
    description:
      'Vòng "Royal Road" hay gặp trong ballad châu Á và V-pop: bắt đầu lơ lửng ở bậc 4, kết ở 6m tạo cảm giác day dứt.',
    quizable: true,
    difficulty: 2,
    tags: ['v-pop', 'ballad'],
  },
  {
    id: 'p-6-5-4-5',
    name: 'Vòng 6–5–4–5',
    label: '6–5–4–5',
    degrees: ['6m', '5', '4', '5'],
    exampleInC: 'Am G F G',
    description:
      'Bass đi bậc xuống rồi trồi lên lại, nghe như giọng thứ (La thứ). Dùng cho đoạn dạo hoặc phiên khúc trầm.',
    quizable: true,
    difficulty: 1,
    tags: ['giọng thứ', 'cơ bản'],
  },
  {
    id: 'p-canon',
    name: 'Vòng Canon',
    label: '1–5–6–3–4–1–4–5',
    degrees: ['1', '5', '6m', '3m', '4', '1', '4', '5'],
    exampleInC: 'C G Am Em F C F G',
    description:
      'Vòng Canon (Pachelbel) — 8 hợp âm, bass đi xuống từng bậc rồi lên. Dùng được cho gần như mọi ballad, đặc biệt đoạn dạo và đám cưới.',
    quizable: false,
    difficulty: 2,
    tags: ['canon', 'ballad', '8 hợp âm'],
  },
  {
    id: 'p-bass-down',
    name: 'Bass chạy xuống',
    label: '1–5/7–6–6/5–4–1/3–2–5',
    degrees: ['1', '5/7', '6m', '6m/5', '4', '1/3', '2m', '5'],
    exampleInC: 'C G/B Am Am/G F C/E Dm G',
    description:
      'Biến thể Canon dùng hợp âm đảo để bass đi liền bậc C–B–A–G–F–E–D–G. Tay trái chơi đúng nốt sau dấu "/", tay phải giữ hợp âm.',
    quizable: false,
    difficulty: 2,
    tags: ['bass', 'hợp âm đảo', 'ballad'],
  },
  {
    id: 'p-2-5-1',
    name: 'Vòng 2–5–1',
    label: '2–5–1',
    degrees: ['2m7', '57', '1maj7'],
    exampleInC: 'Dm7 G7 Cmaj7',
    description:
      'Chuỗi hạ át → át → chủ với hợp âm 7, màu jazz/bossa. Dùng ở câu kết hoặc để chuyển về chủ âm thật "sang".',
    quizable: true,
    difficulty: 2,
    tags: ['jazz', 'hợp âm 7', 'kết'],
  },
  {
    id: 'p-37-6',
    name: 'III7 → 6',
    label: 'III7–6',
    degrees: ['37', '6m'],
    exampleInC: 'E7 Am',
    description:
      'Át phụ của bậc 6: hợp âm E7 (có nốt G♯) kéo rất mạnh về Am. Nghe thấy một nốt "lạ" thăng lên ngay trước hợp âm thứ là dấu hiệu.',
    quizable: false,
    difficulty: 2,
    tags: ['át phụ', 'hợp âm 7'],
  },
  {
    id: 'p-1-37-6-4',
    name: 'Vòng 1–III7–6–4',
    label: '1–III7–6–4',
    degrees: ['1', '37', '6m', '4'],
    exampleInC: 'C E7 Am F',
    description:
      'Đưa III7 vào vòng 4 hợp âm: thay bậc 5 của 1–5–6–4 bằng E7 cho cảm xúc mạnh hơn. Rất hay gặp trong ballad 8x-9x.',
    quizable: true,
    difficulty: 2,
    tags: ['át phụ', '8x-9x'],
  },
  {
    id: 'p-4-4m-1',
    name: '4–4m–1',
    label: 'IV–iv–I',
    degrees: ['4', '4m', '1'],
    exampleInC: 'F Fm C',
    description:
      'Mượn hợp âm thứ từ giọng thứ cùng tên: F → Fm → C. Nốt A hạ xuống A♭ rồi về G nghe rất "buồn ngọt", hợp cho câu kết.',
    quizable: false,
    difficulty: 2,
    tags: ['hợp âm mượn', 'kết'],
  },
  {
    id: 'p-1-4-4m-1',
    name: 'Vòng 1–4–4m–1',
    label: '1–4–4m–1',
    degrees: ['1', '4', '4m', '1'],
    exampleInC: 'C F Fm C',
    description:
      'Bản 4 hợp âm của IV–iv–I để đố và luyện: nghe kỹ chỗ hợp âm thứ 3 tối lại dù bass vẫn ở bậc 4.',
    quizable: true,
    difficulty: 2,
    tags: ['hợp âm mượn'],
  },
  {
    id: 'p-1-17-4',
    name: '1–1/7–4',
    label: 'I–I7–IV',
    degrees: ['1', '17', '4'],
    exampleInC: 'C C7 F',
    description:
      'Thêm nốt 7 thứ (B♭ trong tone C) vào hợp âm chủ để biến nó thành át phụ của bậc 4. Dùng để "mở" sang điệp khúc bắt đầu bằng bậc 4.',
    quizable: false,
    difficulty: 2,
    tags: ['át phụ', 'hợp âm 7'],
  },
  {
    id: 'p-1-17-4-4m',
    name: 'Vòng 1–1/7–4–4m',
    label: 'I–I7–IV–iv',
    degrees: ['1', '17', '4', '4m'],
    exampleInC: 'C C7 F Fm',
    description:
      'Kết hợp I–I7–IV với hợp âm mượn iv: nốt bè trong đi xuống liền bậc C–B♭–A–A♭. Khó nghe hơn, dành cho cuối lộ trình.',
    quizable: true,
    difficulty: 3,
    tags: ['át phụ', 'hợp âm mượn'],
  },
  {
    id: 'p-color-1-5-6-4',
    name: '1–5–6–4 màu sắc',
    label: '1add9–5sus4–6m7–4maj7',
    degrees: ['1add9', '5sus4', '6m7', '4maj7'],
    exampleInC: 'Cadd9 Gsus4 Am7 Fmaj7',
    description:
      'Vòng 1–5–6–4 "tô màu" bằng add9, sus4, m7, maj7 — âm thanh ballad hiện đại. Bass vẫn y như vòng gốc, chỉ khác tay phải.',
    quizable: true,
    difficulty: 3,
    tags: ['add9', 'sus4', 'maj7', 'ballad hiện đại'],
  },
  {
    id: 'p-1-3-4-5',
    name: 'Vòng 1–3–4–5',
    label: '1–3–4–5',
    degrees: ['1', '3m', '4', '5'],
    exampleInC: 'C Em F G',
    description:
      'Bass đi lên 1 → 3 → 4 → 5, nghe như đang "dâng" lên. Hay dùng ở cuối phiên khúc để đẩy vào điệp khúc.',
    quizable: true,
    difficulty: 1,
    tags: ['pop', 'dâng'],
  },
];
