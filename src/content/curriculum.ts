import type { CurriculumPhase, MelodyLevel, ProtocolStep } from './schemas';

/** Cấp độ "Đàn lại giai điệu" — id khớp music-engine (m1..m8). */
export const melodyLevels: readonly MelodyLevel[] = [
  {
    id: 'm1',
    name: 'Cấp 1 · 3 nốt liền bậc',
    description: '3 nốt đi liền bậc trong khoảng bậc 1–5.',
    noteCount: [3, 3],
    phase: 1,
  },
  {
    id: 'm2',
    name: 'Cấp 2 · 4 nốt trong 1–6',
    description: '4 nốt trong khoảng bậc 1–6, chủ yếu đi liền bậc.',
    noteCount: [4, 4],
    phase: 1,
  },
  {
    id: 'm3',
    name: 'Cấp 3 · Nhảy quãng 3',
    description: '4–5 nốt, có bước nhảy quãng 3 (như 1–3, 3–5).',
    noteCount: [4, 5],
    phase: 2,
  },
  {
    id: 'm4',
    name: 'Cấp 4 · Xuống dưới chủ âm',
    description: '5–6 nốt, có bậc 5 và 6 thấp nằm dưới chủ âm.',
    noteCount: [5, 6],
    phase: 2,
  },
  {
    id: 'm5',
    name: 'Cấp 5 · Nhảy tới quãng 5',
    description: '6 nốt, có bước nhảy rộng tới quãng 5.',
    noteCount: [6, 6],
    phase: 2,
  },
  {
    id: 'm6',
    name: 'Cấp 6 · Giọng thứ',
    description: '6–8 nốt trong giọng thứ (chủ âm là bậc 6 của giọng trưởng song song).',
    noteCount: [6, 8],
    phase: 3,
  },
  {
    id: 'm7',
    name: 'Cấp 7 · Nốt thăng/giáng lướt',
    description: '6–8 nốt, có nốt thăng/giáng lướt qua ngoài gam.',
    noteCount: [6, 8],
    phase: 3,
  },
  {
    id: 'm8',
    name: 'Cấp 8 · Tự do',
    description: '8 nốt tự do, gần như một câu hát thật.',
    noteCount: [8, 8],
    phase: 4,
  },
];

/** 4 giai đoạn của giáo án 9 tuần (docs/CURRICULUM.md). */
export const curriculumPhases: readonly CurriculumPhase[] = [
  {
    phase: 1,
    name: 'Nền tảng',
    weeks: [1, 2],
    ear: 'Cảm chủ âm; bậc 1-3-5 rồi đủ 1–7 trong giọng trưởng',
    melody: '3 nốt liền bậc trong 1–5 → 4 nốt trong 1–6',
    hands: 'Trưởng/thứ 3 thế, 12 tone',
    realSongs: 'Tìm tone 3 bài quen mỗi ngày',
    melodyLevels: ['m1', 'm2'],
  },
  {
    phase: 2,
    name: 'Bass & chức năng',
    weeks: [3, 5],
    ear: 'Bậc bass; đố vòng 4 hợp âm (top 10 vòng V-pop); trưởng vs thứ song song',
    melody: '4–6 nốt, có nhảy quãng, xuống dưới chủ âm (5, 6 thấp)',
    hands: 'Ballad rải, slow rock, pop móc; bass chạy xuống',
    realSongs: '1 bài mỗi 2 ngày, đủ 6 bước',
    melodyLevels: ['m3', 'm4', 'm5'],
  },
  {
    phase: 3,
    name: 'Màu sắc',
    weeks: [6, 7],
    ear: 'III7, VI7, I7→IV, iv mượn, sus4/add9; nghe chuyển tone',
    melody: '6–8 nốt, nốt thăng/giáng lướt, nhịp đơn giản',
    hands: 'Dạo đầu, kết bài, nâng tone',
    realSongs: 'Điệp khúc bài lạ ở 1/2 tốc độ',
    melodyLevels: ['m6', 'm7'],
  },
  {
    phase: 4,
    name: 'Tổng hợp',
    weeks: [8, 9],
    ear: 'Bài thi rút gọn mỗi ngày',
    melody: 'Cả điệp khúc bài thật',
    hands: 'Setlist Tết 6–8 bài',
    realSongs: '"Bài lạ 15 phút" mỗi ngày; thi ngày 6/2',
    melodyLevels: ['m8'],
  },
];

/** Quy trình 6 bước gỡ một bài (trợ lý gỡ bài). */
export const songProtocol: readonly ProtocolStep[] = [
  {
    step: 1,
    title: 'Tìm chủ âm',
    instruction: 'Nghe đoạn kết điệp khúc, hát nốt "nhà" — nốt nghe yên nhất. Tìm nốt đó trên đàn.',
    tip: 'Bật drone chủ âm và hát theo bài: nốt "nhà" sẽ hòa hợp với drone ở cuối câu.',
  },
  {
    step: 2,
    title: 'Trưởng hay thứ',
    instruction: 'Hát 1–3–5 trưởng rồi 6–1–3 thứ trên nốt vừa tìm; cái nào khớp với bài thì chọn.',
    tip: 'Bài buồn chưa chắc là giọng thứ — tin vào tai, không đoán theo cảm xúc.',
  },
  {
    step: 3,
    title: 'Nghe bass',
    instruction: 'Theo nốt trầm từng ô nhịp và ghi bậc (1, 4, 5, 6, 2, 3…).',
    tip: 'Hát nhẩm nốt bass rồi đi về chủ âm để đếm bậc; nghe chậm nếu bass khó nghe.',
  },
  {
    step: 4,
    title: 'Ghép hợp âm',
    instruction:
      'Từ bậc bass suy ra hợp âm diatonic (1, 4, 5 trưởng; 2, 3, 6 thứ). Nghe lại chỗ "lạ".',
    tip: 'Chỗ nghe sáng bất ngờ thường là III7 hoặc I7; chỗ nghe buồn bất ngờ thường là iv mượn.',
  },
  {
    step: 5,
    title: 'Chọn điệu đệm',
    instruction: 'Chọn điệu theo nhịp bài: ballad rải, slow rock 12/8 hay pop móc nhịp.',
    tip: 'Gõ nhịp theo bản thu (tap tempo): đếm được 1-2-3 trong mỗi phách thì là 12/8.',
  },
  {
    step: 6,
    title: 'Đệm và hát',
    instruction: 'Đệm và hát ở 70% tốc độ trước, rồi lên đúng tốc độ; đổi tone cho hợp giọng.',
    tip: 'Không dừng khi sai — giữ nhịp tay trái, hát tiếp và sửa ở lượt sau.',
  },
];
