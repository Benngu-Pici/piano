import type { AccompPattern, PatternCell } from './schemas';

type Cell = NonNullable<PatternCell>;

/** Tạo lưới `steps` ô; các ô không khai báo là null (nghỉ / ngân). */
function grid(steps: number, hits: Readonly<Record<number, Cell>>): PatternCell[] {
  return Array.from({ length: steps }, (_, i) => hits[i] ?? null);
}

/** Lưới toàn một vai trò (ví dụ tay phải đánh hợp âm mọi ô). */
function every(steps: number, cell: Cell, accents: Readonly<Record<number, Cell>> = {}) {
  return Array.from({ length: steps }, (_, i): PatternCell => accents[i] ?? cell);
}

/**
 * Điệu đệm dạng lưới.
 * 4/4: 16 ô = nốt móc kép (4 ô / phách). 12/8: 12 ô = nốt móc đơn (3 ô / phách chấm dôi).
 * 6/8: 6 ô = nốt móc đơn (3 ô / phách chấm dôi, 2 phách / ô nhịp).
 */
export const patterns: readonly AccompPattern[] = [
  {
    id: 'ballad-co-ban',
    name: 'Ballad cơ bản (khối)',
    timeSignature: '4/4',
    beatsPerBar: 4,
    stepsPerBeat: 4,
    beatUnit: 'quarter',
    steps: 16,
    bpmRange: [60, 84],
    //        phách: 1           2           3           4
    left: grid(16, { 0: 'R', 8: '5' }),
    right: grid(16, { 0: 'chord', 4: 'chord', 8: 'chord', 12: 'chord' }),
    description:
      'Bước đệm đầu tiên: tay trái giữ nốt gốc ở phách 1 và quãng 5 ở phách 3, tay phải bấm hợp âm khối mỗi phách. Dùng để làm quen đổi hợp âm đúng lúc trước khi rải.',
    tips: [
      'Tay phải chọn thế đảo gần nhất để ngón tay di chuyển ít nhất.',
      'Bấm nhẹ phách 2 và 4, nhấn hơn ở phách 1.',
      'Nhấn pedal ngay sau khi đổi hợp âm, nhả ra khi đổi hợp âm kế tiếp.',
    ],
  },
  {
    id: 'ballad-rai',
    name: 'Ballad rải',
    timeSignature: '4/4',
    beatsPerBar: 4,
    stepsPerBeat: 4,
    beatUnit: 'quarter',
    steps: 16,
    bpmRange: [56, 80],
    left: grid(16, { 0: 'R', 2: '5', 4: '8', 6: '10', 8: '8', 10: '5', 12: '8', 14: '5' }),
    right: grid(16, { 0: 'chord', 8: 'chord-high' }),
    description:
      'Điệu đệm ballad kinh điển: tay trái rải móc đơn gốc – 5 – 8 – 10 rồi đi xuống, tay phải giữ hợp âm ở phách 1 và nhắc lại cao hơn ở phách 3 (hoặc hát/đàn giai điệu).',
    tips: [
      'Giữ tay trái đều như máy, tay phải mới là chỗ thể hiện cảm xúc.',
      'Nếu quãng 10 quá xa, thay bằng quãng 3 lên quãng tám (vẫn cùng nốt).',
      'Với hợp âm đảo (G/B), tay trái rải từ nốt bass sau dấu "/".',
      'Pedal đổi theo từng hợp âm để tiếng rải không bị nhòe.',
    ],
  },
  {
    id: 'pop-moc-nhip',
    name: 'Pop móc nhịp',
    timeSignature: '4/4',
    beatsPerBar: 4,
    stepsPerBeat: 4,
    beatUnit: 'quarter',
    steps: 16,
    bpmRange: [80, 112],
    // Nhóm 3+3+2 (móc đơn): nhấn ở ô 0, 6, 12.
    left: grid(16, { 0: 'R', 6: 'R', 12: '5' }),
    right: grid(16, { 0: 'chord', 6: 'chord', 10: 'chord', 12: 'chord', 14: 'chord-high' }),
    description:
      'Điệu pop/V-pop sôi động: chia nhịp 3+3+2 (móc đơn) nên tiếng nhấn rơi lệch phách ("móc"). Tay trái và tay phải nhấn cùng chỗ, tay phải chêm thêm ở cuối ô nhịp.',
    tips: [
      'Đếm "1 – và – 2 – VÀ – 3 – và – 4 – và": tiếng nhấn thứ hai rơi vào "và" của phách 2.',
      'Đàn ngắn, gọn (staccato nhẹ), ít pedal.',
      'Bật metronome ở tốc độ chậm (80) cho đến khi tiếng móc tự nhiên.',
    ],
  },
  {
    id: 'slow-rock-12-8',
    name: 'Slow rock 12/8',
    timeSignature: '12/8',
    beatsPerBar: 4,
    stepsPerBeat: 3,
    beatUnit: 'dottedQuarter',
    steps: 12,
    bpmRange: [48, 72],
    left: grid(12, { 0: 'R', 3: '5', 6: '8', 9: '5' }),
    right: every(12, 'chord', { 0: 'chord-high', 6: 'chord-high' }),
    description:
      'Điệu slow rock (nhạc 8x-9x rất hay dùng): tay phải đánh chùm ba liên tục, mỗi phách 3 tiếng; tay trái đi gốc – 5 – 8 – 5 trên từng phách. BPM tính theo phách chấm dôi.',
    tips: [
      'Đếm "1-2-3, 2-2-3, 3-2-3, 4-2-3"; nhấn tiếng đầu mỗi nhóm.',
      'Tay phải thả lỏng cổ tay, đàn nhẹ hai tiếng sau trong nhóm.',
      'Ở phách 4 có thể cho tay trái đi nốt nối sang hợp âm kế tiếp.',
    ],
  },
  {
    id: 'ballad-6-8',
    name: 'Ballad chậm 6/8',
    timeSignature: '6/8',
    beatsPerBar: 2,
    stepsPerBeat: 3,
    beatUnit: 'dottedQuarter',
    steps: 6,
    bpmRange: [40, 60],
    left: grid(6, { 0: 'R', 1: '5', 2: '8', 3: '10', 4: '8', 5: '5' }),
    right: grid(6, { 0: 'chord', 3: 'chord-high' }),
    description:
      'Rải đều 6 nốt móc đơn mỗi ô nhịp, cảm giác đung đưa như valse chậm. Hợp với bài trữ tình, lãng mạn.',
    tips: [
      'Đếm "1-2-3, 4-5-6", nhấn nhẹ tiếng 1 và tiếng 4.',
      'Giữ pedal suốt ô nhịp nếu hợp âm không đổi.',
    ],
  },
];
