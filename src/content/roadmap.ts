import { KEY_NAMES, type ChordQuality, type KeyName, type RoadmapWeek } from './schemas';

const ALL_KEYS: KeyName[] = [...KEY_NAMES];
const TRIADS: ChordQuality[] = ['major', 'minor'];
const ALL_DEGREES = [1, 2, 3, 4, 5, 6, 7];
const BASIC_QUIZ = ['p-1-5-6-4', 'p-6-4-1-5', 'p-1-6-4-5', 'p-1-6-2-5'];

/** Ngày bắt đầu lộ trình (thứ Hai) và ngày diễn thử trước Tết. */
export const ROADMAP_START = '2026-12-07';
export const ROADMAP_END = '2027-02-06';

/** Lộ trình 9 tuần, 7/12/2026 → 6/2/2027. Khối plan30 = 30 phút, plan60 = 60 phút. */
export const roadmap: readonly RoadmapWeek[] = [
  {
    index: 1,
    startDate: '2026-12-07',
    title: 'Gam và hợp âm đảo 12 tone',
    goals: [
      'Bấm hợp âm trưởng/thứ ở cả 3 thế (gốc, đảo 1, đảo 2) trong 12 tone không cần nghĩ.',
      'Nhận ra bậc 1, 3, 5 khi nghe sau cadence I–IV–V–I.',
      'Làm quen kiểm tra MIDI và phím tắt của app.',
    ],
    milestones: [
      { id: 'w1-device', text: 'Kết nối MIDI controller, kiểm tra thiết bị thành công' },
      { id: 'w1-triads-root', text: 'Chord Drill trưởng/thứ thế gốc 12 tone: đúng ≥ 90%' },
      {
        id: 'w1-triads-inv',
        text: 'Chord Drill trưởng/thứ có đảo 1–2: phản xạ trung bình < 2 giây',
      },
      { id: 'w1-ear-135', text: 'Nghe bậc 1–3–5: đúng ≥ 80% trong 20 câu' },
    ],
    plan30: [
      {
        activity: 'chordDrill',
        minutes: 15,
        note: 'Trưởng/thứ, 12 tone, đủ 3 thế. Nói to tên hợp âm khi bấm.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 2000 },
      },
      {
        activity: 'earDegree',
        minutes: 10,
        note: 'Chỉ bậc 1, 3, 5 — hát nhẩm từ chủ âm lên trước khi trả lời.',
        config: { mode: 'note', degrees: [1, 3, 5], randomKey: true },
      },
      {
        activity: 'free',
        minutes: 5,
        note: 'Chạy gam trưởng hai tay 1 quãng tám ở 3 tone bất kỳ.',
        config: { focus: 'Gam trưởng hai tay' },
      },
    ],
    plan60: [
      {
        activity: 'free',
        minutes: 10,
        note: 'Khởi động: gam trưởng hai tay theo vòng quãng 5 (C G D A E B…).',
        config: { focus: 'Gam trưởng 12 tone theo vòng quãng 5' },
      },
      {
        activity: 'chordDrill',
        minutes: 15,
        note: 'Thế gốc, 12 tone — tập cho nhanh.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0], targetMs: 1500 },
      },
      {
        activity: 'chordDrill',
        minutes: 15,
        note: 'Trộn cả 3 thế: gốc, đảo 1, đảo 2.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 2000 },
      },
      {
        activity: 'earDegree',
        minutes: 15,
        note: 'Bậc 1, 3, 5 rồi thêm dần 2 và 4 khi đã đúng ≥ 80%.',
        config: { mode: 'note', degrees: [1, 2, 3, 4, 5], randomKey: true },
      },
      {
        activity: 'free',
        minutes: 5,
        note: 'Đàn tự do một bài quen bằng hợp âm khối.',
        config: { focus: 'Đàn tự do' },
      },
    ],
  },
  {
    index: 2,
    startDate: '2026-12-14',
    title: 'Vòng 1–5–6–4 và điệu ballad rải',
    goals: [
      'Đàn vòng 1–5–6–4 ở 12 tone với thế đảo gần nhất.',
      'Tay trái rải ballad đều ở 60–72 BPM.',
      'Nghe đủ 7 bậc giai điệu.',
    ],
    milestones: [
      { id: 'w2-1564-keys', text: 'Đàn vòng 1–5–6–4 ở C, G, D, F, B♭ không dừng' },
      { id: 'w2-ballad-72', text: 'Điệu ballad rải đều ở 72 BPM, 8 ô nhịp liền' },
      { id: 'w2-ear-7', text: 'Nghe bậc đủ 1–7: đúng ≥ 70%' },
      { id: 'w2-song-1', text: 'Đệm trọn bài mẫu "Chiều phố nhỏ"' },
    ],
    plan30: [
      {
        activity: 'chordDrill',
        minutes: 8,
        note: 'Ôn trưởng/thứ có đảo, ưu tiên tone ít dấu.',
        config: {
          keys: ['C', 'G', 'D', 'F', 'Bb', 'A', 'E'],
          qualities: TRIADS,
          inversions: [0, 1, 2],
          targetMs: 1500,
        },
      },
      {
        activity: 'earDegree',
        minutes: 7,
        note: 'Đủ 7 bậc giai điệu.',
        config: { mode: 'note', degrees: ALL_DEGREES, randomKey: true },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Ballad rải trên vòng 1–5–6–4, bắt đầu 60 BPM.',
        config: { patternId: 'ballad-rai', bpm: 60, withMetronome: true },
      },
      {
        activity: 'songs',
        minutes: 5,
        note: 'Đệm "Chiều phố nhỏ", hiện bậc để thấy vòng 1–5–6–4.',
        config: { songIds: ['mau-chieu-pho-nho'], transpose: false, showDegrees: true },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Trưởng/thứ có đảo, 12 tone.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 1500 },
      },
      {
        activity: 'earDegree',
        minutes: 10,
        note: 'Đủ 7 bậc giai điệu.',
        config: { mode: 'note', degrees: ALL_DEGREES, randomKey: true },
      },
      {
        activity: 'free',
        minutes: 10,
        note: 'Vòng 1–5–6–4 qua 12 tone theo vòng quãng 5, tay phải dùng thế đảo gần nhất.',
        config: { focus: 'Vòng 1–5–6–4 12 tone' },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Ballad cơ bản rồi chuyển sang ballad rải.',
        config: { patternId: 'ballad-co-ban', bpm: 66, withMetronome: true },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Ballad rải, tăng dần 60 → 72 BPM.',
        config: { patternId: 'ballad-rai', bpm: 66, withMetronome: true },
      },
      {
        activity: 'songs',
        minutes: 10,
        note: 'Đệm "Chiều phố nhỏ" vừa đàn vừa hát nhẩm.',
        config: { songIds: ['mau-chieu-pho-nho'], transpose: false, showDegrees: true },
      },
    ],
  },
  {
    index: 3,
    startDate: '2026-12-21',
    title: 'Cảm âm bậc bass, vòng 6–4–1–5 và Canon',
    goals: [
      'Nghe nốt bass và gọi đúng bậc — nền tảng để nghe vòng hòa âm.',
      'Phân biệt 1–5–6–4, 6–4–1–5, 1–6–4–5 khi nghe.',
      'Đàn vòng Canon 8 hợp âm ở C và G.',
    ],
    milestones: [
      { id: 'w3-ear-bass', text: 'Nghe bậc bass 1–7: đúng ≥ 75%' },
      { id: 'w3-quiz-basic', text: 'Đố vòng (4 vòng cơ bản): đúng ≥ 70%' },
      { id: 'w3-canon', text: 'Đàn vòng Canon ở C và G với ballad rải' },
    ],
    plan30: [
      {
        activity: 'earDegree',
        minutes: 10,
        note: 'Chế độ nốt bass: nghe nốt thấp nhất và hát nó lên về chủ âm.',
        config: { mode: 'bass', degrees: ALL_DEGREES, randomKey: true },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Theo dõi đường bass để đoán vòng.',
        config: { progressionIds: BASIC_QUIZ, answerMode: 'choice', randomKey: true },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Canon với ballad rải ở C rồi G.',
        config: { patternId: 'ballad-rai', bpm: 66, withMetronome: true },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Ôn trưởng/thứ có đảo, 12 tone.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 1200 },
      },
      {
        activity: 'earDegree',
        minutes: 15,
        note: 'Bậc bass 1–7.',
        config: { mode: 'bass', degrees: ALL_DEGREES, randomKey: true },
      },
      {
        activity: 'progressionQuiz',
        minutes: 15,
        note: 'Chọn đáp án, sau đó thử đàn lại vòng vừa nghe.',
        config: { progressionIds: BASIC_QUIZ, answerMode: 'choice', randomKey: true },
      },
      {
        activity: 'free',
        minutes: 10,
        note: 'Học thuộc vòng Canon C G Am Em F C F G, rồi chuyển sang G.',
        config: { focus: 'Vòng Canon ở C và G' },
      },
      {
        activity: 'songs',
        minutes: 10,
        note: 'Đệm "Chiều phố nhỏ" ở tone khác (đổi +2 hoặc −3).',
        config: { songIds: ['mau-chieu-pho-nho'], transpose: true, showDegrees: true },
      },
    ],
  },
  {
    index: 4,
    startDate: '2026-12-28',
    title: 'Bass chạy xuống, sus4 / add9 / maj7',
    goals: [
      'Đàn vòng bass chạy xuống với hợp âm đảo (G/B, Am/G, C/E).',
      'Bấm sus4, add9, maj7, m7 nhanh ở 12 tone.',
      'Nghe được hợp âm theo bậc (không chỉ nốt bass).',
    ],
    milestones: [
      { id: 'w4-color-chords', text: 'Chord Drill sus4/add9/maj7/m7: đúng ≥ 85%' },
      { id: 'w4-bass-down', text: 'Đàn vòng bass chạy xuống ở C, G, D liền mạch' },
      { id: 'w4-song-2', text: 'Đệm trọn bài mẫu "Mùa đông năm ấy"' },
      { id: 'w4-ear-chord', text: 'Nghe hợp âm theo bậc (1, 4, 5, 6): đúng ≥ 70%' },
    ],
    plan30: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Hợp âm màu: sus4, add9, maj7, m7 ở thế gốc.',
        config: {
          keys: ALL_KEYS,
          qualities: ['sus4', 'add9', 'maj7', 'm7'],
          inversions: [0],
          targetMs: 2500,
        },
      },
      {
        activity: 'earDegree',
        minutes: 5,
        note: 'Chế độ hợp âm: bậc 1, 4, 5, 6.',
        config: { mode: 'chord', degrees: [1, 4, 5, 6], randomKey: true },
      },
      {
        activity: 'songs',
        minutes: 15,
        note: '"Mùa đông năm ấy": tay trái theo đúng nốt bass sau dấu "/".',
        config: { songIds: ['mau-mua-dong-nam-ay'], transpose: false, showDegrees: true },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 15,
        note: 'Hợp âm màu ở thế gốc rồi đảo 1.',
        config: {
          keys: ALL_KEYS,
          qualities: ['sus4', 'add9', 'maj7', 'm7'],
          inversions: [0, 1],
          targetMs: 2500,
        },
      },
      {
        activity: 'earDegree',
        minutes: 10,
        note: 'Hợp âm theo bậc 1–6.',
        config: { mode: 'chord', degrees: [1, 2, 3, 4, 5, 6], randomKey: true },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Thêm vòng 4–5–3–6 và 1–3–4–5.',
        config: {
          progressionIds: [...BASIC_QUIZ, 'p-4-5-3-6', 'p-1-3-4-5'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'free',
        minutes: 10,
        note: 'Vòng bass chạy xuống C G/B Am Am/G F C/E Dm G ở C, G, D.',
        config: { focus: 'Bass chạy xuống 3 tone' },
      },
      {
        activity: 'songs',
        minutes: 15,
        note: '"Mùa đông năm ấy" với ballad rải; thử tô màu bằng add9/maj7.',
        config: { songIds: ['mau-mua-dong-nam-ay'], transpose: false, showDegrees: true },
      },
    ],
  },
  {
    index: 5,
    startDate: '2027-01-04',
    title: 'Đổi tone, pop móc nhịp, slow rock',
    goals: [
      'Đổi tone bài hát theo giọng người hát chỉ trong vài giây.',
      'Đàn điệu pop móc nhịp và slow rock 12/8 đúng nhịp.',
      'Nghe được vòng hòa âm ở tone ngẫu nhiên.',
    ],
    milestones: [
      { id: 'w5-transpose', text: 'Đệm 1 bài mẫu ở 3 tone khác nhau' },
      { id: 'w5-pop-96', text: 'Pop móc nhịp ở 96 BPM, 8 ô nhịp không lệch' },
      { id: 'w5-slowrock', text: 'Slow rock 12/8 ở 60 BPM đều tay' },
      { id: 'w5-quiz-80', text: 'Đố vòng (6 vòng): đúng ≥ 80%' },
    ],
    plan30: [
      {
        activity: 'progressionQuiz',
        minutes: 8,
        note: 'Tone ngẫu nhiên, 6 vòng.',
        config: {
          progressionIds: [...BASIC_QUIZ, 'p-4-5-3-6', 'p-1-3-4-5'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'rhythm',
        minutes: 8,
        note: 'Pop móc nhịp, bắt đầu 80 BPM.',
        config: { patternId: 'pop-moc-nhip', bpm: 80, withMetronome: true },
      },
      {
        activity: 'rhythm',
        minutes: 7,
        note: 'Slow rock 12/8 trên vòng 1–6–4–5.',
        config: { patternId: 'slow-rock-12-8', bpm: 54, withMetronome: true },
      },
      {
        activity: 'songs',
        minutes: 7,
        note: 'Đổi tone bài mẫu theo "tone của bạn".',
        config: {
          songIds: ['mau-chieu-pho-nho', 'mau-mua-dong-nam-ay'],
          transpose: true,
          showDegrees: true,
        },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Trộn trưởng, thứ, 7, maj7, m7 có đảo.',
        config: {
          keys: ALL_KEYS,
          qualities: ['major', 'minor', '7', 'maj7', 'm7'],
          inversions: [0, 1, 2],
          targetMs: 2000,
        },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Đàn lại vòng vừa nghe trên MIDI.',
        config: {
          progressionIds: [...BASIC_QUIZ, 'p-4-5-3-6', 'p-1-3-4-5'],
          answerMode: 'play',
          randomKey: true,
        },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Pop móc nhịp 80 → 96 BPM.',
        config: { patternId: 'pop-moc-nhip', bpm: 88, withMetronome: true },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Slow rock 12/8.',
        config: { patternId: 'slow-rock-12-8', bpm: 60, withMetronome: true },
      },
      {
        activity: 'songs',
        minutes: 20,
        note: 'Cả 3 bài mẫu, mỗi bài ở 2 tone; "Bến sông quê" dùng slow rock.',
        config: {
          songIds: ['mau-chieu-pho-nho', 'mau-mua-dong-nam-ay', 'mau-ben-song-que'],
          transpose: true,
          showDegrees: true,
        },
      },
    ],
  },
  {
    index: 6,
    startDate: '2027-01-11',
    title: 'III7, IV–iv–I, I–I7–IV',
    goals: [
      'Nghe và đàn át phụ III7 → 6 và I → I7 → IV.',
      'Nghe được hợp âm mượn iv (4m) trong câu kết.',
      'Bấm hợp âm 7 ở mọi thế đảo.',
    ],
    milestones: [
      { id: 'w6-dom7-inv', text: 'Chord Drill hợp âm 7 có đảo 1–3: đúng ≥ 85%' },
      { id: 'w6-quiz-color', text: 'Đố vòng có III7, IV–iv, I–I7: đúng ≥ 70%' },
      { id: 'w6-song-3', text: 'Đệm trọn bài mẫu "Bến sông quê" (slow rock)' },
    ],
    plan30: [
      {
        activity: 'chordDrill',
        minutes: 8,
        note: 'Hợp âm 7 và m (cho III7 → 6m).',
        config: { keys: ALL_KEYS, qualities: ['7', 'minor'], inversions: [0, 1, 2, 3] },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Vòng có át phụ và hợp âm mượn.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-1-37-6-4', 'p-1-4-4m-1', 'p-1-17-4-4m'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'songs',
        minutes: 12,
        note: '"Bến sông quê": chú ý A7 → Dm và B♭ → B♭m → F.',
        config: { songIds: ['mau-ben-song-que'], transpose: false, showDegrees: true },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Hợp âm 7 đủ 4 thế.',
        config: {
          keys: ALL_KEYS,
          qualities: ['7', 'm7', 'maj7'],
          inversions: [0, 1, 2, 3],
          targetMs: 2500,
        },
      },
      {
        activity: 'earDegree',
        minutes: 10,
        note: 'Hợp âm theo bậc 1–7.',
        config: { mode: 'chord', degrees: ALL_DEGREES, randomKey: true },
      },
      {
        activity: 'progressionQuiz',
        minutes: 15,
        note: 'Trộn vòng cơ bản với vòng có III7, iv, I7.',
        config: {
          progressionIds: [
            'p-1-5-6-4',
            'p-6-4-1-5',
            'p-1-37-6-4',
            'p-1-4-4m-1',
            'p-1-17-4-4m',
            'p-2-5-1',
          ],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'rhythm',
        minutes: 10,
        note: 'Slow rock 12/8 trên I–I7–IV–iv.',
        config: { patternId: 'slow-rock-12-8', bpm: 60, withMetronome: true },
      },
      {
        activity: 'songs',
        minutes: 15,
        note: 'Ráp "Bến sông quê", sau đó bài thật đầu tiên của bạn.',
        config: { songIds: ['mau-ben-song-que'], transpose: true, showDegrees: true },
      },
    ],
  },
  {
    index: 7,
    startDate: '2027-01-18',
    title: 'Dạo đầu, kết bài và nâng tone',
    goals: [
      'Có 2–3 mẫu dạo đầu (lấy 4 ô nhịp cuối điệp khúc) và 2 mẫu kết bài (IV–iv–I, 2–5–1).',
      'Nâng tone nửa cung / một cung ở điệp khúc cuối mượt mà.',
      'Chọn danh sách 6–8 bài thật để hoàn thiện.',
    ],
    milestones: [
      { id: 'w7-intro', text: 'Soạn dạo đầu cho 3 bài' },
      { id: 'w7-ending', text: 'Kết bài bằng IV–iv–I và 2–5–1 ở 3 tone' },
      { id: 'w7-modulate', text: 'Nâng tone +1 ở điệp khúc cuối một bài, không ngắt nhịp' },
      { id: 'w7-setlist', text: 'Chốt danh sách 6–8 bài, đã nhập vào Kho bài' },
    ],
    plan30: [
      {
        activity: 'progressionQuiz',
        minutes: 5,
        note: 'Khởi động tai với vòng tổng hợp.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-4-5-3-6', 'p-1-37-6-4', 'p-2-5-1'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'free',
        minutes: 10,
        note: 'Dạo đầu & kết bài: IV–iv–I, 2–5–1 ở tone bài đang tập.',
        config: { focus: 'Dạo đầu và kết bài' },
      },
      {
        activity: 'songs',
        minutes: 15,
        note: 'Bài thật của bạn: thử nâng tone +1 ở điệp khúc cuối.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 10,
        note: 'Ôn tổng hợp mọi loại hợp âm.',
        config: {
          keys: ALL_KEYS,
          qualities: ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'],
          inversions: [0, 1, 2],
          targetMs: 1500,
        },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Đàn lại vòng vừa nghe ở tone ngẫu nhiên.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-4-5-3-6', 'p-1-37-6-4', 'p-1-4-4m-1', 'p-2-5-1'],
          answerMode: 'play',
          randomKey: true,
        },
      },
      {
        activity: 'free',
        minutes: 15,
        note: 'Soạn dạo đầu (4 ô nhịp cuối điệp khúc) và kết bài cho 3 bài.',
        config: { focus: 'Dạo đầu, kết bài, nâng tone' },
      },
      {
        activity: 'songs',
        minutes: 25,
        note: 'Bài thật: ráp dạo đầu → phiên khúc → điệp khúc → nâng tone → kết.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
    ],
  },
  {
    index: 8,
    startDate: '2027-01-25',
    title: 'Hoàn thiện 6–8 bài',
    goals: [
      'Đệm trọn 6–8 bài từ đầu đến cuối, không dừng.',
      'Mỗi bài chốt tone hợp giọng và điệu đệm phù hợp.',
      'Giữ tai nhạy bằng đố vòng mỗi ngày.',
    ],
    milestones: [
      { id: 'w8-songs-4', text: '4 bài đệm trọn không dừng' },
      { id: 'w8-songs-8', text: '6–8 bài đệm trọn không dừng' },
      { id: 'w8-record', text: 'Ghi âm/ghi hình 2 bài và tự nghe lại' },
    ],
    plan30: [
      {
        activity: 'progressionQuiz',
        minutes: 5,
        note: 'Đố nhanh để giữ tai.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-6-4-1-5', 'p-4-5-3-6', 'p-1-37-6-4', 'p-1-4-4m-1'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'songs',
        minutes: 25,
        note: 'Hai bài trong danh sách, đàn trọn từ đầu đến cuối.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
    ],
    plan60: [
      {
        activity: 'chordDrill',
        minutes: 5,
        note: 'Khởi động nhanh.',
        config: { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 1000 },
      },
      {
        activity: 'progressionQuiz',
        minutes: 10,
        note: 'Đàn lại vòng vừa nghe.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-6-4-1-5', 'p-4-5-3-6', 'p-1-37-6-4', 'p-1-4-4m-1'],
          answerMode: 'play',
          randomKey: true,
        },
      },
      {
        activity: 'songs',
        minutes: 45,
        note: '3–4 bài trong danh sách, ưu tiên bài còn vấp.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
    ],
  },
  {
    index: 9,
    startDate: '2027-02-01',
    title: 'Diễn thử trước Tết',
    goals: [
      'Đệm cho người khác hát (hoặc tự đàn hát) trọn danh sách.',
      'Xử lý tình huống: người hát lệch tone, quên lời, vào sai nhịp.',
      'Sẵn sàng đàn cho gia đình dịp Tết (6/2/2027).',
    ],
    milestones: [
      { id: 'w9-runthrough', text: 'Diễn thử toàn bộ danh sách liền một lượt' },
      { id: 'w9-live-singer', text: 'Đệm cho ít nhất 1 người hát thật' },
      { id: 'w9-on-the-fly', text: 'Đổi tone tại chỗ theo giọng người hát' },
      { id: 'w9-tet', text: 'Diễn thử trước Tết hoàn tất' },
    ],
    plan30: [
      {
        activity: 'progressionQuiz',
        minutes: 5,
        note: 'Đố nhanh để làm nóng tai.',
        config: {
          progressionIds: ['p-1-5-6-4', 'p-6-4-1-5', 'p-4-5-3-6', 'p-1-37-6-4'],
          answerMode: 'choice',
          randomKey: true,
        },
      },
      {
        activity: 'songs',
        minutes: 25,
        note: 'Diễn thử 3–4 bài liền, không dừng khi sai.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
    ],
    plan60: [
      {
        activity: 'free',
        minutes: 5,
        note: 'Khởi động ngón: gam và vòng 1–5–6–4 ở tone bài đầu.',
        config: { focus: 'Khởi động trước khi diễn' },
      },
      {
        activity: 'songs',
        minutes: 45,
        note: 'Diễn thử trọn danh sách như biểu diễn thật.',
        config: { songIds: [], transpose: true, showDegrees: false },
      },
      {
        activity: 'free',
        minutes: 10,
        note: 'Tập lại đoạn vấp nhất trong lượt diễn.',
        config: { focus: 'Sửa đoạn vấp' },
      },
    ],
  },
];
