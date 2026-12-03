import {
  KEY_NAMES,
  type ChordDrillConfig,
  type ChordQuality,
  type EarDegreeConfig,
  type KeyName,
  type KeyMode,
  type MelodyLevelId,
  type MinorScale,
  type PracticeBlock,
  type RhythmLevelId,
  type RoadmapWeek,
} from './schemas';

/**
 * Lộ trình 9 tuần theo docs/CURRICULUM.md (4 giai đoạn).
 *
 * Mỗi tuần có 4 kiểu buổi:
 * - `plan40`: buổi chuẩn có đàn — khởi động 5', tai 10', giai điệu 10', drill 5', bài thật 10'.
 * - `plan30`: buổi ngắn có đàn — drill 5', tai 10', giai điệu 10', bài thật 5'.
 * - `planNoInstrument`: buổi không có đàn 20' (điện thoại + tai nghe).
 * - `planCheckpoint`: ngày kiểm tra (`checkpointDay`), cùng định dạng mọi tuần.
 */

const ALL_KEYS: KeyName[] = [...KEY_NAMES];
/**
 * Tuần 1–2: 6 tone trưởng hay gặp trong nhạc pop/V-pop (C, G, F, D, B♭, A).
 * Hợp âm thứ đi kèm là thứ song song của chúng (Am, Em, Dm, Bm, Gm, F♯m) → `minorRoots`.
 */
const COMMON_KEYS: KeyName[] = ['C', 'G', 'F', 'D', 'Bb', 'A'];
const COMMON_MINOR_ROOTS: KeyName[] = ['A', 'E', 'D', 'B', 'G', 'F#'];
/** Tuần 3: thêm E, E♭, A♭ (thứ song song C♯m, Cm, Fm). Tuần 4 trở đi: đủ 12 tone. */
const WEEK3_KEYS: KeyName[] = [...COMMON_KEYS, 'E', 'Eb', 'Ab'];
const WEEK3_MINOR_ROOTS: KeyName[] = [...COMMON_MINOR_ROOTS, 'Db', 'C', 'F'];
const TRIADS: ChordQuality[] = ['major', 'minor'];
const ALL_DEGREES = [1, 2, 3, 4, 5, 6, 7];

/** 4 vòng nền tảng nhất. */
const QUIZ_BASIC = ['p-1-5-6-4', 'p-6-4-1-5', 'p-1-6-4-5', 'p-1-6-2-5'];
/** Top 10 vòng V-pop (giai đoạn 2). */
const QUIZ_TOP10 = [
  ...QUIZ_BASIC,
  'p-4-5-3-6',
  'p-6-5-4-5',
  'p-1-3-4-5',
  'p-2-5-1',
  'p-1-37-6-4',
  'p-1-4-4m-1',
];
/** Vòng màu sắc (giai đoạn 3): át phụ, hợp âm mượn, hợp âm màu. */
const QUIZ_COLOR = [
  'p-1-5-6-4',
  'p-1-37-6-4',
  'p-1-4-4m-1',
  'p-1-17-4-4m',
  'p-color-1-5-6-4',
  'p-2-5-1',
];
/** Mọi vòng đố được (giai đoạn 4). */
const QUIZ_ALL = [...QUIZ_TOP10, 'p-1-17-4-4m', 'p-color-1-5-6-4'];

/** Vòng giọng thứ (id 'pm-…'), thêm dần từ tuần 3. */
const QUIZ_MINOR_W3 = ['pm-i-vi-iii-vii', 'pm-i-iv-v7-i'];
const QUIZ_MINOR_W4 = [...QUIZ_MINOR_W3, 'pm-i-vi-vii-i', 'pm-vi-vii-i'];
const QUIZ_MINOR_W5 = [...QUIZ_MINOR_W4, 'pm-andalusian', 'pm-i-vi-iv-v7'];
/** Vòng thứ có màu (giai đoạn 3): V7, Andalusian, I7 → iv. */
const QUIZ_MINOR_COLOR = ['pm-i-vi-iv-v7', 'pm-andalusian', 'pm-iv-v7-i-i7', 'pm-i-iv-vii-iii'];
/** Mọi vòng thứ đố được. */
const QUIZ_MINOR_ALL = [...QUIZ_MINOR_W5, 'pm-i-iv-vii-iii', 'pm-iv-v7-i-i7'];

const BOTH_MODES: KeyMode[] = ['major', 'minor'];

/** Tiết tấu giai điệu theo giai đoạn (giai đoạn 1: chỉ cao độ). */
const RHYTHM_P2: RhythmLevelId[] = ['r1', 'r2'];
const RHYTHM_P3: RhythmLevelId[] = ['r3', 'r4'];
const RHYTHM_P4: RhythmLevelId[] = ['r1', 'r2', 'r3', 'r4', 'r5'];

/** Ngày thi cuối khóa (thứ Bảy, ngày cuối của tuần 9). */
export const EXAM_DATE = '2027-02-06';

/** Ngày bắt đầu lộ trình (thứ Hai) và ngày thi trước Tết. */
export const ROADMAP_START = '2026-12-07';
export const ROADMAP_END = EXAM_DATE;

/* ------------------------------------------------------------------ */
/* Khối dựng sẵn                                                        */
/* ------------------------------------------------------------------ */

const free = (minutes: number, focus: string, note: string): PracticeBlock => ({
  activity: 'free',
  minutes,
  note,
  config: { focus },
});

const drill = (minutes: number, note: string, config: ChordDrillConfig): PracticeBlock => ({
  activity: 'chordDrill',
  minutes,
  note,
  config,
});

const ear = (minutes: number, note: string, config: EarDegreeConfig): PracticeBlock => ({
  activity: 'earDegree',
  minutes,
  note,
  config,
});

const quiz = (
  minutes: number,
  note: string,
  progressionIds: string[],
  answerMode: 'choice' | 'play' = 'choice',
  keys?: KeyName[],
  modes?: KeyMode[],
): PracticeBlock => ({
  activity: 'progressionQuiz',
  minutes,
  note,
  config: {
    progressionIds,
    answerMode,
    randomKey: true,
    ...(keys && { keys }),
    ...(modes && { modes }),
  },
});

/** Đố vòng trộn giọng trưởng + giọng thứ (từ tuần 3): vòng thứ hỏi ở chủ âm thứ của tone. */
const quizMixed = (
  minutes: number,
  note: string,
  major: string[],
  minor: string[],
  answerMode: 'choice' | 'play' = 'choice',
  keys?: KeyName[],
): PracticeBlock => quiz(minutes, note, [...major, ...minor], answerMode, keys, BOTH_MODES);

const melody = (
  minutes: number,
  note: string,
  levels: MelodyLevelId[],
  keys?: KeyName[],
): PracticeBlock => ({
  activity: 'melodyEcho',
  minutes,
  note,
  config: keys ? { levels, randomKey: true, keys } : { levels, randomKey: true },
});

const RHYTHM_TIP = 'Có tiết tấu: vỗ lại nhịp dài–ngắn trước rồi mới đàn.';

/** Khối giai điệu từ tuần 3: chấm cả cao độ lẫn tiết tấu (`rhythm`). */
const melodyR = (
  minutes: number,
  note: string,
  levels: MelodyLevelId[],
  rhythm: RhythmLevelId[],
  keys?: KeyName[],
): PracticeBlock => ({
  activity: 'melodyEcho',
  minutes,
  note: `${note} ${RHYTHM_TIP}`,
  config: { levels, rhythm, randomKey: true, ...(keys && { keys }) },
});

/**
 * Tai giọng thứ (tuần 3–5): bậc tính từ chủ âm thứ; `keys` là chủ âm giọng thứ (A = La thứ).
 * Tuần 3 thứ tự nhiên, từ tuần 4 thứ hòa âm (bậc 7 = nốt dẫn ♯7).
 */
const earMinor = (
  minutes: number,
  minorScale: MinorScale,
  degrees: number[],
  keys?: KeyName[],
): PracticeBlock =>
  ear(
    minutes,
    minorScale === 'harmonic'
      ? 'Tai giọng thứ (thứ hòa âm): nghe câu kết i–iv–V7–i, lấy chủ âm thứ làm "nhà". Bậc 7 là nốt dẫn ♯7 — nghe "căng", muốn lên ngay chủ âm.'
      : 'Tai giọng thứ (thứ tự nhiên): nghe câu kết định tone, lấy chủ âm thứ làm "nhà" rồi hát 1–2–3 (bậc 3 thứ nghe "buồn").',
    { mode: 'note', keyMode: 'minor', minorScale, degrees, randomKey: true, ...(keys && { keys }) },
  );

/** Chord Drill chế độ "Nối hợp âm": chấm voice-leading và chất lượng tiếng đàn. */
const seqDrill = (
  minutes: number,
  note: string,
  length: 2 | 3 | 4,
  progressions: string[] | undefined,
  config: ChordDrillConfig,
): PracticeBlock =>
  drill(minutes, note, {
    ...config,
    sequence: progressions ? { length, progressions } : { length },
    touchQuality: true,
  });

const rhythm = (minutes: number, note: string, patternId: string, bpm: number): PracticeBlock => ({
  activity: 'rhythm',
  minutes,
  note,
  config: { patternId, bpm, withMetronome: true },
});

const songs = (
  minutes: number,
  note: string,
  songIds: string[] = [],
  showDegrees = false,
): PracticeBlock => ({
  activity: 'songs',
  minutes,
  note,
  config: { songIds, transpose: true, showDegrees },
});

/** Nghe chủ động 1 bài trong đầu (buổi không có đàn). */
const activeListening = (minutes: number, note: string): PracticeBlock =>
  free(minutes, 'Nghe chủ động', note);

/** Buổi kiểm tra cuối tuần (20 bậc, 10 vòng, 10 giai điệu, 20 hợp âm). */
const weeklyCheckpoint = (note: string): PracticeBlock[] => [
  {
    activity: 'checkpoint',
    minutes: 25,
    note,
    config: { ear: 20, quiz: 10, melody: 10, drill: 20 },
  },
  activeListening(
    10,
    'Nghe chủ động 1 bài: đoán chủ âm và bass trong đầu. Phần còn lại của ngày nghỉ ngơi.',
  ),
];

/* ------------------------------------------------------------------ */
/* 9 tuần                                                               */
/* ------------------------------------------------------------------ */

export const roadmap: readonly RoadmapWeek[] = [
  /* ---------------- Giai đoạn 1: Nền tảng ---------------- */
  {
    index: 1,
    phase: 1,
    startDate: '2026-12-07',
    title: 'Cảm chủ âm và bậc 1–3–5',
    goals: [
      'Cảm được nốt "nhà" (chủ âm) sau mỗi câu kết.',
      'Nhận ra bậc 1, 3, 5 rồi thêm 2, 4 trong giọng trưởng.',
      'Hát số bậc rồi đàn lại câu 3 nốt liền bậc.',
      'Bấm hợp âm trưởng/thứ thế gốc ở 6 tone hay gặp (C, G, F, D, B♭, A) và thứ song song (Am, Em, Dm, Bm, Gm, F♯m).',
    ],
    milestones: [
      {
        id: 'w1-device',
        text: 'Chọn được nguồn vào (MIDI / micro / bàn phím) và kiểm tra thiết bị',
      },
      { id: 'w1-ear-135', text: 'Nghe bậc 1–3–5: đúng ≥ 80% trong 20 câu' },
      { id: 'w1-melody-m1', text: 'Đàn lại giai điệu cấp m1: đúng ≥ 80%' },
      {
        id: 'w1-drill-root',
        text: 'Chord Drill trưởng/thứ thế gốc, 6 tone hay gặp + thứ song song: đúng ≥ 90%, phản xạ trung bình < 3 giây',
      },
      { id: 'w1-checkpoint', text: 'Hoàn thành bài kiểm tra tuần 1 (mục tiêu ~60%)' },
    ],
    plan30: [
      drill(5, 'Trưởng/thứ thế gốc: C G F D B♭ A và Am Em Dm Bm Gm F♯m. Mục tiêu < 3 giây.', {
        keys: COMMON_KEYS,
        minorRoots: COMMON_MINOR_ROOTS,
        qualities: TRIADS,
        inversions: [0],
        targetMs: 3000,
      }),
      ear(10, 'Chỉ bậc 1, 3, 5 — hát nhẩm từ chủ âm lên trước khi trả lời.', {
        mode: 'note',
        degrees: [1, 3, 5],
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(10, 'Nghe → hát số bậc → đàn. Hát xong mới bấm.', ['m1'], COMMON_KEYS),
      free(
        5,
        'Tìm tone bài quen',
        'Bài thật (bước 1): mở 1 bài quen, hát nốt "nhà" và tìm trên đàn.',
      ),
    ],
    plan40: [
      free(
        5,
        'Gam và hợp âm theo vòng quãng 5',
        'Khởi động: gam trưởng hai tay + hợp âm I ở C → G → D → A, rồi F → B♭ (6 tone của tuần).',
      ),
      ear(10, 'Bậc 1, 3, 5 trước; đúng ≥ 80% thì thêm 2 và 4.', {
        mode: 'note',
        degrees: [1, 2, 3, 4, 5],
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(10, 'Câu 3 nốt liền bậc trong 1–5. Hát số bậc rồi mới đàn.', ['m1'], COMMON_KEYS),
      drill(5, 'Trưởng/thứ thế gốc, 6 tone hay gặp + thứ song song — nói to tên hợp âm khi bấm.', {
        keys: COMMON_KEYS,
        minorRoots: COMMON_MINOR_ROOTS,
        qualities: TRIADS,
        inversions: [0],
        targetMs: 3000,
      }),
      free(
        10,
        'Tìm tone 3 bài quen',
        'Bài thật (bước 1–2): 3 bài quen — hát nốt "nhà", tìm trên đàn, thử 1–3–5 hay 6–1–3.',
      ),
    ],
    planNoInstrument: [
      ear(8, 'Nghe bậc 1–3–5 bằng tai nghe.', {
        mode: 'note',
        degrees: [1, 3, 5],
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(7, 'Đàn lại trên phím ảo, hát số bậc trước.', ['m1'], COMMON_KEYS),
      activeListening(5, 'Nghe 1 bài quen, hát nhẩm nốt "nhà" ở cuối điệp khúc.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 1: đo điểm xuất phát, đừng lo nếu thấp.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 60, quiz: 60, melody: 60, drill: 65 },
  },
  {
    index: 2,
    phase: 1,
    startDate: '2026-12-14',
    title: 'Đủ 7 bậc và hợp âm 3 thế',
    goals: [
      'Nghe đủ 7 bậc giai điệu trong giọng trưởng.',
      'Đàn lại câu 4 nốt trong khoảng bậc 1–6.',
      'Bấm trưởng/thứ ở cả 3 thế (gốc, đảo 1, đảo 2) trong 6 tone hay gặp + thứ song song.',
      'Tìm tone 3 bài quen mỗi ngày.',
    ],
    milestones: [
      { id: 'w2-ear-7', text: 'Nghe bậc đủ 1–7: đúng ≥ 70%' },
      { id: 'w2-melody-m2', text: 'Đàn lại giai điệu cấp m2: đúng ≥ 80%' },
      {
        id: 'w2-drill-inv',
        text: 'Chord Drill trưởng/thứ 3 thế, 6 tone hay gặp + thứ song song: phản xạ trung bình < 2.5 giây',
      },
      { id: 'w2-find-tonic', text: 'Ghi tone của 10 bài quen vào Kho bài' },
      { id: 'w2-voice-leading', text: 'Nối hợp âm 2 hợp âm: "Mượt" ≥ 70% số lượt' },
      { id: 'w2-checkpoint', text: 'Bài kiểm tra tuần 2 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 2 hợp âm (C → G, Am → F…): giữ nốt chung, di chuyển ít nhất — chọn thế đảo gần nhất thay vì nhảy về thế gốc.',
        2,
        ['p-1-5-6-4', 'p-6-4-1-5'],
        {
          keys: COMMON_KEYS,
          minorRoots: COMMON_MINOR_ROOTS,
          qualities: TRIADS,
          inversions: [0, 1, 2],
          targetMs: 2500,
        },
      ),
      ear(10, 'Đủ 7 bậc giai điệu.', {
        mode: 'note',
        degrees: ALL_DEGREES,
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(10, 'Câu 4 nốt trong 1–6; trộn với m1 khi sai nhiều.', ['m1', 'm2'], COMMON_KEYS),
      free(5, 'Tìm tone bài quen', 'Bài thật (bước 1–2): tìm chủ âm và trưởng/thứ của 1 bài.'),
    ],
    plan40: [
      free(
        5,
        'Hợp âm 3 thế theo vòng quãng 5',
        'Khởi động: hợp âm gốc → đảo 1 → đảo 2 ở C G D A F B♭, rồi thứ song song Am Em Bm F♯m Dm Gm.',
      ),
      ear(10, 'Đủ 7 bậc giai điệu; hát từ chủ âm lên hoặc xuống.', {
        mode: 'note',
        degrees: ALL_DEGREES,
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(10, 'Câu 4 nốt trong 1–6. Nghe → hát số bậc → đàn → so lại.', ['m2'], COMMON_KEYS),
      drill(5, 'Trưởng/thứ trộn 3 thế, 6 tone hay gặp + thứ song song.', {
        keys: COMMON_KEYS,
        minorRoots: COMMON_MINOR_ROOTS,
        qualities: TRIADS,
        inversions: [0, 1, 2],
        targetMs: 2500,
      }),
      free(
        10,
        'Tìm tone 3 bài quen',
        'Bài thật (bước 1–2): 3 bài quen — chủ âm trong ≤ 1 phút, rồi trưởng hay thứ.',
      ),
    ],
    planNoInstrument: [
      ear(8, 'Đủ 7 bậc giai điệu.', {
        mode: 'note',
        degrees: ALL_DEGREES,
        randomKey: true,
        keys: COMMON_KEYS,
      }),
      melody(7, 'Phím ảo, cấp m2.', ['m2'], COMMON_KEYS),
      activeListening(5, 'Nghe 1 bài, đoán trưởng hay thứ bằng cách hát 1–3–5 / 6–1–3 trong đầu.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 2: so với tuần 1 để thấy tiến bộ.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 64, quiz: 62, melody: 63, drill: 70 },
  },

  /* ---------------- Giai đoạn 2: Bass & chức năng ---------------- */
  {
    index: 3,
    phase: 2,
    startDate: '2026-12-21',
    title: 'Bậc bass và 4 vòng nền tảng',
    goals: [
      'Nghe nốt bass và gọi đúng bậc.',
      'Phân biệt 4 vòng 1–5–6–4, 6–4–1–5, 1–6–4–5, 1–6–2–5.',
      'Đàn lại câu có nhảy quãng 3.',
      'Tay trái rải ballad đều ở 60–72 BPM.',
      'Mở rộng tone: thêm E, E♭, A♭ (và C♯m, Cm, Fm) vào drill, tai và giai điệu.',
      'Làm quen tai giọng thứ: chủ âm thứ làm "nhà", bậc 1–5 của thứ tự nhiên.',
      'Đố vòng có thêm 2 vòng thứ (i–VI–III–VII, i–iv–V7–i).',
    ],
    milestones: [
      { id: 'w3-ear-bass', text: 'Nghe bậc bass 1–7: đúng ≥ 70%' },
      { id: 'w3-quiz-basic', text: 'Đố vòng (4 vòng nền tảng): đúng ≥ 70%' },
      { id: 'w3-melody-m3', text: 'Đàn lại giai điệu cấp m3: đúng ≥ 75%' },
      { id: 'w3-song-6steps', text: 'Gỡ trọn 1 bài theo 6 bước (bài mẫu hoặc bài của bạn)' },
      {
        id: 'w3-drill-9',
        text: 'Chord Drill trưởng/thứ có đảo, 9 tone (thêm E, E♭, A♭): đúng ≥ 85%, phản xạ < 2.5 giây',
      },
      { id: 'w3-checkpoint', text: 'Bài kiểm tra tuần 3 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 2 hợp âm trong 4 vòng nền tảng, 9 tone: giữ nốt chung, tay phải di chuyển ít nhất.',
        2,
        QUIZ_BASIC,
        {
          keys: WEEK3_KEYS,
          minorRoots: WEEK3_MINOR_ROOTS,
          qualities: TRIADS,
          inversions: [0, 1, 2],
          targetMs: 2500,
        },
      ),
      ear(6, 'Nốt bass: hát nốt thấp nhất rồi đi về chủ âm.', {
        mode: 'bass',
        degrees: ALL_DEGREES,
        randomKey: true,
        keys: WEEK3_KEYS,
      }),
      earMinor(4, 'natural', [1, 2, 3, 4, 5], WEEK3_MINOR_ROOTS),
      melodyR(10, 'Câu có nhảy quãng 3.', ['m2', 'm3'], RHYTHM_P2, WEEK3_KEYS),
      songs(
        5,
        'Bài thật (bước 3): ghi bậc bass 4 ô nhịp đầu điệp khúc.',
        ['mau-chieu-pho-nho'],
        true,
      ),
    ],
    plan40: [
      rhythm(5, 'Khởi động: ballad rải 60 → 72 BPM.', 'ballad-rai', 66),
      quizMixed(
        10,
        'Theo dõi đường bass để đoán vòng; trước tiên nghe trưởng hay thứ.',
        QUIZ_BASIC,
        QUIZ_MINOR_W3,
        'choice',
        WEEK3_KEYS,
      ),
      melodyR(10, 'Câu 4–5 nốt có nhảy quãng 3. Hát số bậc trước.', ['m3'], RHYTHM_P2, WEEK3_KEYS),
      drill(5, 'Trưởng/thứ có đảo, thêm E, E♭, A♭ (và C♯m, Cm, Fm) — ôn thế yếu.', {
        keys: WEEK3_KEYS,
        minorRoots: WEEK3_MINOR_ROOTS,
        qualities: TRIADS,
        inversions: [0, 1, 2],
        targetMs: 2500,
      }),
      songs(
        10,
        'Bài thật (6 bước, 1 bài/2 ngày): ngày lẻ bước 1–3 (chủ âm, trưởng/thứ, bass); ngày chẵn bước 4–6.',
        ['mau-chieu-pho-nho'],
        true,
      ),
    ],
    planNoInstrument: [
      ear(3, 'Nốt bass 1–7.', {
        mode: 'bass',
        degrees: ALL_DEGREES,
        randomKey: true,
        keys: WEEK3_KEYS,
      }),
      earMinor(3, 'natural', [1, 2, 3, 4, 5], WEEK3_MINOR_ROOTS),
      quizMixed(
        5,
        'Đố 4 vòng nền tảng + 2 vòng thứ, chọn đáp án.',
        QUIZ_BASIC,
        QUIZ_MINOR_W3,
        'choice',
        WEEK3_KEYS,
      ),
      melodyR(5, 'Phím ảo, cấp m3.', ['m3'], RHYTHM_P2, WEEK3_KEYS),
      activeListening(4, 'Nghe 1 bài, hát theo bass điệp khúc trong đầu.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 3: phần đố vòng lần đầu tính điểm thật.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 67, quiz: 65, melody: 66, drill: 73 },
  },
  {
    index: 4,
    phase: 2,
    startDate: '2026-12-28',
    title: 'Top vòng V-pop và bass chạy xuống',
    goals: [
      'Đố vòng 8 vòng phổ biến ở tone ngẫu nhiên.',
      'Đàn lại câu có bậc 5, 6 thấp nằm dưới chủ âm.',
      'Đàn vòng bass chạy xuống với hợp âm đảo (G/B, Am/G, C/E).',
      'Điệu pop móc nhịp ở 80–96 BPM.',
      'Tai giọng thứ hòa âm: nhận ra nốt dẫn ♯7; đố thêm vòng thứ VI–VII–i, i–VI–VII–i.',
      'Đủ 12 tone: thêm D♭, B, F♯/G♭ (và B♭m, G♯m, D♯m).',
    ],
    milestones: [
      { id: 'w4-quiz-8', text: 'Đố vòng (8 vòng): đúng ≥ 70%' },
      { id: 'w4-ear-chord', text: 'Nghe hợp âm theo bậc (1, 4, 5, 6): đúng ≥ 70%' },
      { id: 'w4-melody-m4', text: 'Đàn lại giai điệu cấp m4: đúng ≥ 75%' },
      { id: 'w4-song-2', text: 'Gỡ thêm 2 bài theo 6 bước (lưu vòng hợp âm vào Kho bài)' },
      {
        id: 'w4-drill-12',
        text: 'Chord Drill trưởng/thứ có đảo đủ 12 tone: đúng ≥ 85%, phản xạ trung bình < 2 giây',
      },
      { id: 'w4-checkpoint', text: 'Bài kiểm tra tuần 4 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 3 hợp âm: bass chạy xuống C G/B Am Am/G F… — tay phải giữ nốt chung, tay trái đi liền bậc.',
        3,
        ['p-bass-down', 'p-1-6-4-5'],
        { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 2000 },
      ),
      quizMixed(6, '8 vòng phổ biến + vòng thứ.', QUIZ_TOP10.slice(0, 8), QUIZ_MINOR_W4),
      earMinor(4, 'harmonic', [1, 2, 3, 4, 5, 7]),
      melodyR(10, 'Câu xuống dưới chủ âm (5, 6 thấp).', ['m3', 'm4'], RHYTHM_P2),
      songs(5, 'Bài thật (bước 4): chuyển bậc bass thành hợp âm cho 1 đoạn.'),
    ],
    plan40: [
      rhythm(
        5,
        "Khởi động: pop móc nhịp trên 1–6–4–5 (nối hợp âm bass chạy xuống đã có ở buổi 30').",
        'pop-moc-nhip',
        80,
      ),
      ear(10, 'Hợp âm theo bậc 1, 4, 5, 6 rồi thêm 2, 3.', {
        mode: 'chord',
        degrees: [1, 2, 3, 4, 5, 6],
        randomKey: true,
      }),
      melodyR(10, 'Câu 5–6 nốt có 5, 6 thấp dưới chủ âm.', ['m4'], RHYTHM_P2),
      drill(5, 'Trưởng/thứ + 7 có đảo, đủ 12 tone — tone mới D♭, B, F♯ tập chậm trước.', {
        keys: ALL_KEYS,
        qualities: ['major', 'minor', '7'],
        inversions: [0, 1, 2],
        targetMs: 2000,
      }),
      songs(
        10,
        'Bài thật (6 bước, 1 bài/2 ngày): xong bước 3 bass thì sang bước 4 hợp âm, bước 5 chọn điệu.',
        ['mau-mua-dong-nam-ay'],
        true,
      ),
    ],
    planNoInstrument: [
      quizMixed(
        4,
        '8 vòng phổ biến + vòng thứ, chọn đáp án.',
        QUIZ_TOP10.slice(0, 8),
        QUIZ_MINOR_W4,
      ),
      ear(4, 'Hợp âm theo bậc.', { mode: 'chord', degrees: [1, 4, 5, 6], randomKey: true }),
      earMinor(3, 'harmonic', [1, 2, 3, 4, 5, 7]),
      melodyR(5, 'Phím ảo, cấp m4.', ['m4'], RHYTHM_P2),
      activeListening(4, 'Nghe 1 bài, đoán vòng điệp khúc trong đầu.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 4.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 70, quiz: 68, melody: 69, drill: 76 },
  },
  {
    index: 5,
    phase: 2,
    startDate: '2027-01-04',
    title: 'Đủ 10 vòng, trưởng vs thứ, slow rock',
    goals: [
      'Đố đủ top 10 vòng V-pop ở tone ngẫu nhiên.',
      'Phân biệt giọng trưởng và giọng thứ song song; đủ 7 bậc giọng thứ hòa âm.',
      'Đố vòng thứ: thêm Andalusian i–VII–VI–V7 và i–VI–iv–V7.',
      'Đàn lại câu 6 nốt có nhảy tới quãng 5.',
      'Điệu slow rock 12/8 đều tay ở 54–66 BPM.',
    ],
    milestones: [
      { id: 'w5-quiz-10', text: 'Đố vòng (top 10): đúng ≥ 75%' },
      { id: 'w5-melody-m5', text: 'Đàn lại giai điệu cấp m5: đúng ≥ 75%' },
      { id: 'w5-drill-7', text: 'Chord Drill trưởng/thứ/7 có đảo: đúng ≥ 85%' },
      {
        id: 'w5-drill-12-fast',
        text: 'Chord Drill trưởng/thứ 3 thế 12 tone: phản xạ trung bình < 2 giây ở mọi tone (kể cả D♭, B, F♯)',
      },
      { id: 'w5-songs-3', text: 'Đã gỡ đủ 6 bước ít nhất 3 bài' },
      { id: 'w5-checkpoint', text: 'Bài kiểm tra tuần 5 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 3 hợp âm, có vòng thứ i–iv–V7–i: V7 → i giữ nốt chung, nốt dẫn đi lên chủ âm.',
        3,
        ['p-1-6-4-5', 'p-4-5-3-6', 'pm-i-iv-v7-i'],
        {
          keys: ALL_KEYS,
          qualities: ['major', 'minor', '7'],
          inversions: [0, 1, 2],
          targetMs: 2000,
        },
      ),
      quizMixed(6, 'Top 10 vòng + vòng thứ, tone ngẫu nhiên.', QUIZ_TOP10, QUIZ_MINOR_W5),
      earMinor(4, 'harmonic', ALL_DEGREES),
      melodyR(10, 'Câu có nhảy tới quãng 5.', ['m4', 'm5'], RHYTHM_P2),
      songs(5, 'Bài thật (bước 6): đệm + hát ở 70% tốc độ.'),
    ],
    plan40: [
      rhythm(5, 'Khởi động: slow rock 12/8, nhấn đều 3 móc đơn mỗi phách.', 'slow-rock-12-8', 60),
      quizMixed(
        10,
        'Top 10 vòng + vòng thứ; khi sai, nghe lại chỉ phần bass.',
        QUIZ_TOP10,
        QUIZ_MINOR_W5,
      ),
      melodyR(10, 'Câu 6 nốt có nhảy tới quãng 5; trộn cấp m3–m5.', ['m3', 'm4', 'm5'], RHYTHM_P2),
      drill(5, 'Trưởng/thứ/7 có đảo, 12 tone — mục tiêu < 2 giây.', {
        keys: ALL_KEYS,
        qualities: ['major', 'minor', '7'],
        inversions: [0, 1, 2],
        targetMs: 2000,
      }),
      songs(
        10,
        'Bài thật (6 bước, 1 bài/2 ngày): bước 2 thử cả trưởng lẫn thứ song song; bước 6 đổi tone hợp giọng.',
        ['mau-ben-song-que'],
        true,
      ),
    ],
    planNoInstrument: [
      quizMixed(6, 'Top 10 vòng + vòng thứ, chọn đáp án.', QUIZ_TOP10, QUIZ_MINOR_W5),
      earMinor(5, 'harmonic', ALL_DEGREES),
      melodyR(5, 'Phím ảo, cấp m5.', ['m5'], RHYTHM_P2),
      activeListening(4, 'Nghe 1 bài: trưởng hay thứ? Bass đi lên hay xuống?'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 5: hết giai đoạn 2.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 73, quiz: 72, melody: 72, drill: 79 },
  },

  /* ---------------- Giai đoạn 3: Màu sắc ---------------- */
  {
    index: 6,
    phase: 3,
    startDate: '2027-01-11',
    title: 'Màu sắc: III7, I7→IV, iv mượn, sus4/add9',
    goals: [
      'Nghe và đàn át phụ III7 → 6m, VI7 → 2m, I → I7 → IV.',
      'Nghe được hợp âm mượn iv (4m) và màu sus4/add9.',
      'Đàn lại câu giọng thứ 6–8 nốt, cả thứ hòa âm (nốt dẫn ♯7); tiết tấu chấm dôi, đảo phách.',
      'Gỡ điệp khúc bài lạ ở 1/2 tốc độ.',
    ],
    milestones: [
      { id: 'w6-quiz-color', text: 'Đố vòng màu sắc (III7, iv, I7, add9): đúng ≥ 70%' },
      { id: 'w6-ear-chord-7', text: 'Nghe hợp âm theo bậc 1–7: đúng ≥ 70%' },
      { id: 'w6-melody-m6', text: 'Đàn lại giai điệu cấp m6: đúng ≥ 75%' },
      { id: 'w6-drill-color', text: 'Chord Drill 7/maj7/m7/sus4/add9: đúng ≥ 85%' },
      { id: 'w6-checkpoint', text: 'Bài kiểm tra tuần 6 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 4 hợp âm có III7 → 6m, IV → iv: nốt chung giữ nguyên, nốt đổi chỉ đi nửa cung.',
        4,
        ['p-1-37-6-4', 'p-1-4-4m-1', 'pm-i-vi-iv-v7'],
        {
          keys: ALL_KEYS,
          qualities: ['major', 'minor', '7'],
          inversions: [0, 1, 2],
          targetMs: 2000,
        },
      ),
      quizMixed(10, 'Vòng có át phụ, hợp âm mượn và vòng thứ có V7.', QUIZ_COLOR, QUIZ_MINOR_COLOR),
      melodyR(10, 'Câu giọng thứ, cả thứ hòa âm.', ['m5', 'm6', 'm6h'], RHYTHM_P3),
      songs(5, 'Bài lạ (bước 4): tìm chỗ "lạ" trong điệp khúc — III7, I7 hay iv?'),
    ],
    plan40: [
      free(
        5,
        'Màu sắc theo vòng quãng 5',
        'Khởi động: I → I7 → IV → iv → I qua 4 tone theo vòng quãng 5.',
      ),
      quizMixed(
        10,
        'Trộn vòng nền tảng với vòng có III7, iv, I7, add9 và vòng thứ.',
        QUIZ_COLOR,
        QUIZ_MINOR_COLOR,
      ),
      melodyR(10, 'Câu 6–8 nốt giọng thứ; nghe nốt dẫn ♯7 ở thứ hòa âm.', ['m6', 'm6h'], RHYTHM_P3),
      drill(5, 'Hợp âm màu: 7, maj7, m7, sus4, add9.', {
        keys: ALL_KEYS,
        qualities: ['7', 'maj7', 'm7', 'sus4', 'add9'],
        inversions: [0],
        targetMs: 2500,
      }),
      songs(
        10,
        'Bài lạ (6 bước): điệp khúc ở 1/2 tốc độ — bước 3 bass, bước 4 hợp âm, đánh dấu chỗ "lạ".',
      ),
    ],
    planNoInstrument: [
      quizMixed(6, 'Vòng màu sắc + vòng thứ, chọn đáp án.', QUIZ_COLOR, QUIZ_MINOR_COLOR),
      ear(5, 'Hợp âm theo bậc 1–7.', { mode: 'chord', degrees: ALL_DEGREES, randomKey: true }),
      melodyR(5, 'Phím ảo, cấp m6 / m6h.', ['m6', 'm6h'], RHYTHM_P3),
      activeListening(4, 'Nghe 1 bài, đánh dấu chỗ hợp âm nghe "sáng" hoặc "buồn" bất ngờ.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 6: phần vòng có thêm vòng màu sắc.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 76, quiz: 75, melody: 75, drill: 82 },
  },
  {
    index: 7,
    phase: 3,
    startDate: '2027-01-18',
    title: 'Chuyển tone, dạo đầu, kết bài',
    goals: [
      'Nghe ra chỗ chuyển tone (nâng nửa cung / một cung).',
      'Đàn lại câu có nốt thăng/giáng lướt.',
      'Có 2–3 mẫu dạo đầu và 2 mẫu kết bài (IV–iv–I, 2–5–1).',
      'Chốt setlist Tết 6–8 bài.',
    ],
    milestones: [
      { id: 'w7-melody-m7', text: 'Đàn lại giai điệu cấp m7: đúng ≥ 75%' },
      { id: 'w7-quiz-mixed', text: 'Đố vòng trộn (top 10 + màu sắc): đúng ≥ 75%' },
      { id: 'w7-ending', text: 'Kết bài IV–iv–I và 2–5–1 ở 3 tone' },
      { id: 'w7-setlist', text: 'Chốt setlist 6–8 bài, đã nhập vào Kho bài' },
      { id: 'w7-checkpoint', text: 'Bài kiểm tra tuần 7 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Nối 4 hợp âm: I–I7–IV–iv, Andalusian, iv–V7–i–I7 — giữ nốt chung, bè trong đi nửa cung.',
        4,
        ['p-1-17-4-4m', 'p-color-1-5-6-4', 'pm-andalusian', 'pm-iv-v7-i-i7'],
        {
          keys: ALL_KEYS,
          qualities: ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'],
          inversions: [0, 1, 2],
          targetMs: 1800,
        },
      ),
      quizMixed(10, 'Vòng trộn trưởng + thứ, tone ngẫu nhiên.', QUIZ_ALL, QUIZ_MINOR_ALL),
      melodyR(10, 'Câu có nốt thăng/giáng lướt.', ['m6', 'm6h', 'm7'], RHYTHM_P3),
      songs(5, 'Setlist: thử nâng tone +1 ở điệp khúc cuối.'),
    ],
    plan40: [
      free(
        5,
        'Dạo đầu và kết bài',
        'Khởi động: dạo đầu bằng 4 ô nhịp cuối điệp khúc, kết bằng IV–iv–I hoặc 2–5–1.',
      ),
      quizMixed(
        10,
        'Vòng trộn trưởng + thứ; đàn lại vòng vừa nghe.',
        QUIZ_ALL,
        QUIZ_MINOR_ALL,
        'play',
      ),
      melodyR(10, 'Câu 6–8 nốt có nốt thăng/giáng lướt.', ['m7'], RHYTHM_P3),
      drill(5, 'Hợp âm điểm yếu (app tự chọn từ lịch sử).', {
        keys: ALL_KEYS,
        qualities: ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'],
        inversions: [0, 1, 2],
        targetMs: 1500,
      }),
      songs(10, 'Bài lạ (6 bước): điệp khúc ở 1/2 tốc độ; bước 6 thử nâng tone ở điệp khúc cuối.'),
    ],
    planNoInstrument: [
      quizMixed(6, 'Vòng trộn trưởng + thứ, chọn đáp án.', QUIZ_ALL, QUIZ_MINOR_ALL),
      ear(5, 'Nốt giai điệu 1–7, tone ngẫu nhiên.', {
        mode: 'note',
        degrees: ALL_DEGREES,
        randomKey: true,
      }),
      melodyR(5, 'Phím ảo, cấp m7.', ['m7'], RHYTHM_P3),
      activeListening(4, 'Nghe 1 bài có chuyển tone: đoán chỗ chuyển và lên mấy nửa cung.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 7: hết giai đoạn 3.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 80, quiz: 78, melody: 78, drill: 85 },
  },

  /* ---------------- Giai đoạn 4: Tổng hợp ---------------- */
  {
    index: 8,
    phase: 4,
    startDate: '2027-01-25',
    title: 'Bài thi rút gọn mỗi ngày + setlist Tết',
    goals: [
      'Làm "bài lạ 15 phút" mỗi ngày: chủ âm → vòng điệp khúc → đệm hát.',
      'Đàn lại cả câu điệp khúc bài thật.',
      'Đệm trọn setlist 6–8 bài không dừng.',
    ],
    milestones: [
      { id: 'w8-tonic-30s', text: 'Tìm chủ âm bài lạ trong ≤ 30 giây (3 bài liền)' },
      { id: 'w8-melody-m8', text: 'Đàn lại giai điệu cấp m8: đúng ≥ 80%' },
      { id: 'w8-strange-15', text: 'Gỡ vòng điệp khúc 1 bài lạ đúng ≥ 80% trong ≤ 15 phút' },
      { id: 'w8-setlist-4', text: 'Đệm trọn 4 bài trong setlist không dừng' },
      { id: 'w8-checkpoint', text: 'Bài kiểm tra tuần 8 đạt mục tiêu' },
    ],
    plan30: [
      seqDrill(
        5,
        'Khởi động: nối 4 hợp âm Canon, bass chạy xuống (trưởng và thứ) — tiếng đều, pedal sạch.',
        4,
        ['p-canon', 'p-bass-down', 'pm-bass-chromatic', 'pm-andalusian'],
        { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 1200 },
      ),
      quizMixed(5, 'Đố nhanh để làm nóng tai.', QUIZ_ALL, QUIZ_MINOR_ALL),
      melodyR(5, 'Câu tự do.', ['m8'], RHYTHM_P4),
      songs(15, '"Bài lạ 15 phút": đủ 6 bước, bấm giờ.'),
    ],
    plan40: [
      free(5, 'Khởi động trước bài thi', 'Khởi động: vòng 1–5–6–4 theo vòng quãng 5, hai tay.'),
      quizMixed(5, 'Bài thi rút gọn: tai.', QUIZ_ALL, QUIZ_MINOR_ALL),
      melodyR(10, 'Câu tự do 8 nốt, trộn cấp m6–m8.', ['m6', 'm6h', 'm7', 'm8'], RHYTHM_P4),
      drill(5, 'Hợp âm điểm yếu.', {
        keys: ALL_KEYS,
        qualities: ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'],
        inversions: [0, 1, 2],
        targetMs: 1200,
      }),
      songs(
        15,
        '"Bài lạ 15 phút" (thay khối bài thật 10\'): bước 1 chủ âm ≤ 30 giây → bước 3–4 vòng điệp khúc → bước 6 đệm hát.',
      ),
    ],
    planNoInstrument: [
      quizMixed(6, 'Mọi vòng trưởng + thứ, chọn đáp án.', QUIZ_ALL, QUIZ_MINOR_ALL),
      ear(5, 'Nốt bass 1–7.', { mode: 'bass', degrees: ALL_DEGREES, randomKey: true }),
      melodyR(5, 'Phím ảo, cấp m8.', ['m8'], RHYTHM_P4),
      activeListening(4, 'Nghe 1 bài lạ: đoán chủ âm trong 30 giây, rồi vòng điệp khúc.'),
    ],
    planCheckpoint: weeklyCheckpoint('Kiểm tra tuần 8: diễn tập trước bài thi.'),
    checkpointDay: 'sun',
    checkpointTargets: { ear: 84, quiz: 82, melody: 82, drill: 88 },
  },
  {
    index: 9,
    phase: 4,
    startDate: '2027-02-01',
    title: 'Về đích: thi ngày 6/2',
    goals: [
      'Giữ nhịp bài thi rút gọn mỗi ngày, không học thêm thứ mới.',
      'Diễn thử trọn setlist Tết.',
      'Thi ngày 6/2: 5 bài chưa từng tập — tìm tone, gỡ hợp âm, đệm hát, đàn giai điệu.',
    ],
    milestones: [
      { id: 'w9-runthrough', text: 'Diễn thử trọn setlist 6–8 bài liền một lượt' },
      { id: 'w9-exam-tonic', text: 'Bài thi: tìm chủ âm 5 bài, mỗi bài ≤ 30 giây' },
      { id: 'w9-exam-chords', text: 'Bài thi: vòng điệp khúc đúng ≥ 80% trong ≤ 15 phút mỗi bài' },
      {
        id: 'w9-exam-melody',
        text: 'Bài thi: đàn lại giai điệu điệp khúc đúng ≥ 90% trong ≤ 10 phút',
      },
      { id: 'w9-exam-sing', text: 'Bài thi: đệm + hát trọn bài, giữ nhịp, không dừng' },
    ],
    plan30: [
      seqDrill(
        5,
        'Khởi động: nối 4 hợp âm, app tự chọn vòng — tiếng đều hai tay, pedal sạch.',
        4,
        undefined,
        { keys: ALL_KEYS, qualities: TRIADS, inversions: [0, 1, 2], targetMs: 1000 },
      ),
      quizMixed(5, 'Đố nhanh để làm nóng tai.', QUIZ_ALL, QUIZ_MINOR_ALL),
      melodyR(5, 'Câu tự do.', ['m8'], RHYTHM_P4),
      songs(15, '"Bài lạ 15 phút" hoặc diễn thử 2 bài trong setlist.'),
    ],
    plan40: [
      free(5, 'Khởi động trước bài thi', 'Khởi động: gam và vòng 1–5–6–4 ở tone bài đầu setlist.'),
      quizMixed(5, 'Bài thi rút gọn: tai.', QUIZ_ALL, QUIZ_MINOR_ALL),
      melodyR(10, 'Câu tự do 8 nốt.', ['m8'], RHYTHM_P4),
      drill(5, 'Hợp âm điểm yếu.', {
        keys: ALL_KEYS,
        qualities: ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'],
        inversions: [0, 1, 2],
        targetMs: 1000,
      }),
      songs(
        15,
        '"Bài lạ 15 phút" đủ 6 bước, rồi diễn thử 1 bài setlist (thay khối bài thật 10\').',
      ),
    ],
    planNoInstrument: [
      quizMixed(6, 'Mọi vòng trưởng + thứ, chọn đáp án.', QUIZ_ALL, QUIZ_MINOR_ALL),
      ear(5, 'Hợp âm theo bậc 1–7.', { mode: 'chord', degrees: ALL_DEGREES, randomKey: true }),
      melodyR(5, 'Phím ảo, cấp m8.', ['m8'], RHYTHM_P4),
      activeListening(4, 'Nghe 1 bài lạ: chủ âm, trưởng/thứ, vòng điệp khúc — tất cả trong đầu.'),
    ],
    planCheckpoint: [
      {
        activity: 'checkpoint',
        minutes: 30,
        note: 'Bài thi Tết 6/2 — phần app chấm: 20 câu bậc, 10 vòng, 10 giai điệu, 20 hợp âm.',
        config: { ear: 20, quiz: 10, melody: 10, drill: 20 },
      },
      songs(
        60,
        'Bài thi Tết — 5 bài chưa từng tập, mỗi bài đủ 6 bước: chủ âm ≤ 30 giây, vòng điệp khúc ≤ 15 phút, giai điệu ≤ 10 phút, đệm hát trọn bài.',
      ),
    ],
    checkpointDay: 'sat',
    examDate: EXAM_DATE,
    checkpointTargets: { ear: 88, quiz: 85, melody: 85, drill: 90 },
  },
];
