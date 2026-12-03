import { LESSON_BEATS_PER_BAR, LESSON_HOLD, type LessonCell } from './schemas';

/**
 * Giáo trình piano cho người đã học 5 năm, nay quay lại: khởi động có phím đen theo vòng quãng 5,
 * gam thứ hòa âm, các mẫu đệm thực chiến và tiểu phẩm TỰ SOẠN (không chép bài có bản quyền).
 *
 * Quy ước dữ liệu:
 * - Mỗi ô dài 1 phách / `subdivision` (mặc định 1 = nốt đen). 4/4 + subdivision 2 → 8 ô mỗi ô nhịp
 *   (móc đơn); 12/8 + subdivision 3 → 12 ô mỗi ô nhịp (phách = nốt đen chấm dôi).
 * - Ô: số = 1 nốt MIDI (Đô4 = 60), mảng = hợp âm, null = lặng, `~` (LESSON_HOLD) = ngân tiếp ô trước.
 *   Nốt chấm dôi / dấu nối = nốt + các ô `~`.
 * - `bpm` tính theo phách (nốt đen; 12/8 là nốt đen chấm dôi).
 */

type Beat = LessonCell;
export { LESSON_HOLD };

export interface BookLesson {
  id: string;
  title: string;
  week: number;
  /** Tempo theo phách (nốt đen; 12/8 = nốt đen chấm dôi). */
  bpm: number;
  /** Tên giọng hiển thị, ví dụ "Sol trưởng · Mi thứ". */
  keyLabel: string;
  /** Hóa biểu: dương = số dấu thăng, âm = số dấu giáng, 0 = không dấu (dấu hóa ghi trên nốt). */
  keySignature: number;
  timeSignature: '4/4' | '3/4' | '12/8';
  /** Số ô mỗi phách: 1 = nốt đen, 2 = móc đơn, 3 = chùm ba. Mặc định 1. */
  subdivision?: 1 | 2 | 3;
  theory: string;
  steps: readonly string[];
  check: string;
  right: readonly Beat[];
  left: readonly Beat[];
  fingers?: { right: readonly number[]; left: readonly number[] };
}

const _ = LESSON_HOLD;
/** n ô ngân liên tiếp. */
const hold = (n: number): Beat[] => Array.from({ length: n }, () => _);

/* ------------------------------------------------------------------ */
/* Khởi động: gam + hợp âm rải theo vòng quãng 5                         */
/* ------------------------------------------------------------------ */

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11, 12];

interface ScaleKey {
  /** Chủ âm tay phải (MIDI). */
  rh: number;
  /** Chủ âm tay trái (MIDI), thấp hơn 1 quãng tám. */
  lh: number;
  /** Ngón tay phải khi đi lên (8 nốt); đi xuống dùng ngược lại. */
  rhFingers: number[];
  lhFingers: number[];
}

interface Bars {
  right: Beat[];
  left: Beat[];
  fr: number[];
  fl: number[];
}

const emptyBars = (): Bars => ({ right: [], left: [], fr: [], fl: [] });

function pushScale(out: Bars, k: ScaleKey, steps: number[]) {
  const down = [...steps].reverse();
  out.right.push(...steps.map((s) => k.rh + s), ...down.map((s) => k.rh + s));
  out.left.push(...steps.map((s) => k.lh + s), ...down.map((s) => k.lh + s));
  out.fr.push(...k.rhFingers, ...[...k.rhFingers].reverse());
  out.fl.push(...k.lhFingers, ...[...k.lhFingers].reverse());
}

/** 4 ô nhịp mỗi tone: gam lên, gam xuống, hợp âm rải I, hợp âm I ngân. */
function majorWarmup(keys: ScaleKey[]): Bars {
  const out = emptyBars();
  for (const k of keys) {
    pushScale(out, k, MAJOR);
    const r = k.rh;
    const b = k.lh - 12;
    out.right.push(r, r + 4, r + 7, r + 12, r + 7, r + 4, r, _);
    out.left.push(b, b + 7, b + 12, b + 16, b + 12, b + 7, b + 12, b + 7);
    out.fr.push(1, 2, 3, 5, 3, 2, 1, 0);
    out.fl.push(5, 2, 1, 0, 0, 0, 0, 0);
    out.right.push([r, r + 4, r + 7], ...hold(7));
    out.left.push([b, b + 12], ...hold(7));
    out.fr.push(0, 0, 0, 0, 0, 0, 0, 0);
    out.fl.push(0, 0, 0, 0, 0, 0, 0, 0);
  }
  return out;
}

interface MinorKey extends ScaleKey {
  /** Hợp âm tay phải i, iv, V7 (thế gần). */
  chords: [number[], number[], number[]];
  /** Bass tay trái cho i, iv, V7, i. */
  bass: [number, number, number, number];
}

/** 3 ô nhịp mỗi tone: gam thứ hòa âm lên, xuống, rồi kết i–iv–V7–i. */
function minorWarmup(keys: MinorKey[]): Bars {
  const out = emptyBars();
  for (const k of keys) {
    pushScale(out, k, HARMONIC_MINOR);
    const [i, iv, v7] = k.chords;
    out.right.push(i, _, iv, _, v7, _, i, _);
    out.left.push(k.bass[0], _, k.bass[1], _, k.bass[2], _, k.bass[3], _);
    out.fr.push(0, 0, 0, 0, 0, 0, 0, 0);
    out.fl.push(0, 0, 0, 0, 0, 0, 0, 0);
  }
  return out;
}

const UP_1231 = [1, 2, 3, 1, 2, 3, 4, 5];
const LH_5432 = [5, 4, 3, 2, 1, 3, 2, 1];
const LH_FLAT = [3, 2, 1, 4, 3, 2, 1, 3];

const sharpSide = majorWarmup([
  { rh: 67, lh: 55, rhFingers: UP_1231, lhFingers: LH_5432 }, // G
  { rh: 62, lh: 50, rhFingers: UP_1231, lhFingers: LH_5432 }, // D
  { rh: 69, lh: 57, rhFingers: UP_1231, lhFingers: LH_5432 }, // A
]);

const flatSide = majorWarmup([
  { rh: 65, lh: 53, rhFingers: [1, 2, 3, 4, 1, 2, 3, 4], lhFingers: LH_5432 }, // F
  { rh: 70, lh: 58, rhFingers: [4, 1, 2, 3, 1, 2, 3, 4], lhFingers: LH_FLAT }, // B♭
  { rh: 63, lh: 51, rhFingers: [3, 1, 2, 3, 4, 1, 2, 3], lhFingers: LH_FLAT }, // E♭
]);

const harmonicMinor = minorWarmup([
  {
    rh: 69,
    lh: 57,
    rhFingers: UP_1231,
    lhFingers: LH_5432,
    chords: [
      [69, 72, 76],
      [69, 74, 77],
      [68, 71, 74],
    ],
    bass: [45, 50, 52, 45],
  }, // Am: Am – Dm – E7 – Am
  {
    rh: 64,
    lh: 52,
    rhFingers: UP_1231,
    lhFingers: LH_5432,
    chords: [
      [64, 67, 71],
      [64, 69, 72],
      [63, 66, 69],
    ],
    bass: [52, 45, 47, 40],
  }, // Em: Em – Am – B7 – Em
  {
    rh: 62,
    lh: 50,
    rhFingers: UP_1231,
    lhFingers: LH_5432,
    chords: [
      [62, 65, 69],
      [62, 67, 70],
      [61, 64, 67],
    ],
    bass: [50, 43, 45, 38],
  }, // Dm: Dm – Gm – A7 – Dm
]);

/* ------------------------------------------------------------------ */
/* Mẫu đệm                                                              */
/* ------------------------------------------------------------------ */

/** Ballad: tay trái rải 8 móc đơn, tay phải hợp âm ở phách 1 và 3. */
function balladBar(lh: number[], chord: number[]): Bars {
  return {
    right: [chord, _, _, _, chord, _, _, _],
    left: lh,
    fr: [],
    fl: [],
  };
}

const concatBars = (bars: Bars[]) => ({
  right: bars.flatMap((b) => b.right),
  left: bars.flatMap((b) => b.left),
});

const G_TRIAD = [67, 71, 74];
const EM_TRIAD = [67, 71, 76];
const C_TRIAD_HI = [67, 72, 76];
const D_TRIAD = [66, 69, 74];
const AM_TRIAD = [69, 72, 76];
const B7_CHORD = [66, 69, 75];

const balladGEm = concatBars([
  balladBar([43, 50, 55, 59, 55, 50, 55, 50], G_TRIAD), // G
  balladBar([40, 47, 52, 55, 52, 47, 52, 47], EM_TRIAD), // Em
  balladBar([48, 55, 60, 64, 60, 55, 60, 55], C_TRIAD_HI), // C
  balladBar([50, 57, 62, 66, 62, 57, 62, 57], D_TRIAD), // D
  balladBar([40, 47, 52, 55, 52, 47, 52, 47], EM_TRIAD), // Em
  balladBar([45, 52, 57, 60, 57, 52, 57, 52], AM_TRIAD), // Am
  balladBar([47, 54, 59, 63, 59, 54, 59, 54], B7_CHORD), // B7
  { right: [EM_TRIAD, ...hold(7)], left: [40, 47, 52, 55, [40, 52], _, _, _], fr: [], fl: [] }, // Em
]);

/** Bass chạy xuống: tay trái quãng 8 ngân cả ô, tay phải nhịp 3+3+2. */
function walkBar(bass: number, chord: number[]): Bars {
  return {
    right: [chord, _, _, chord, _, _, chord, _],
    left: [[bass, bass + 12], ...hold(7)],
    fr: [],
    fl: [],
  };
}

const C_CLOSE = [64, 67, 72];
const AM_CLOSE = [64, 69, 72];
const F_CLOSE = [65, 69, 72];
const DM_CLOSE = [65, 69, 74];
const G7_CLOSE = [65, 71, 74];

const walkdown = concatBars([
  walkBar(48, C_CLOSE), // C
  walkBar(47, C_CLOSE), // C/B
  walkBar(45, AM_CLOSE), // Am
  walkBar(43, AM_CLOSE), // Am/G
  walkBar(41, F_CLOSE), // F
  walkBar(40, C_CLOSE), // C/E
  {
    right: [DM_CLOSE, _, _, DM_CLOSE, G7_CLOSE, _, G7_CLOSE, _],
    left: [[38, 50], _, _, _, [43, 55], _, _, _],
    fr: [],
    fl: [],
  }, // Dm – G7
  { right: [C_CLOSE, ...hold(7)], left: [[36, 48], ...hold(7)], fr: [], fl: [] }, // C
]);

/**
 * Pop móc nhịp (đảo phách): tay phải đánh ở "và" của phách 2, nghỉ phách 4 và đánh trước hợp âm
 * ô sau ở "và" của phách 4 (nối sang phách 1). Tay trái giữ phách: gốc 1, gốc 3, quãng 8 ở phách 4.
 */
function popSyncopation(roots: number[], chords: number[][]) {
  const right: Beat[] = [];
  const left: Beat[] = [];
  chords.forEach((chord, i) => {
    const next = chords[i + 1];
    const last = i === chords.length - 1;
    const r = roots[i]!;
    if (last) {
      right.push(_, ...hold(7));
      left.push(r, ...hold(7));
      return;
    }
    right.push(i === 0 ? chord : _, _, null, chord, _, _, null, next!);
    left.push(r, _, _, _, r, _, r + 12, _);
  });
  return { right, left };
}

const F_POP = [65, 69, 72];
const C_POP = [64, 67, 72];
const DM_POP = [65, 69, 74];
const BB_POP = [65, 70, 74];

const popF = popSyncopation(
  [41, 48, 50, 46, 41, 48, 46, 41],
  [F_POP, C_POP, DM_POP, BB_POP, F_POP, C_POP, BB_POP, F_POP],
);

/** Slow rock 12/8: tay trái rải R-5-8 / 10-8-5 mỗi phách, tay phải hợp âm đủ 12 móc đơn. */
function slowRockBar(halves: [root: number, third: 3 | 4, chord: number[]][]): {
  right: Beat[];
  left: Beat[];
} {
  const right: Beat[] = [];
  const left: Beat[] = [];
  const beatsEach = 4 / halves.length;
  for (const [root, third, chord] of halves) {
    for (let beat = 0; beat < beatsEach; beat++) {
      left.push(
        ...(beat % 2 === 0
          ? [root, root + 7, root + 12]
          : [root + 12 + third, root + 12, root + 7]),
      );
      right.push(chord, chord, chord);
    }
  }
  return { right, left };
}

const D_ROCK = [66, 69, 74];
const BM_ROCK = [66, 71, 74];
const G_ROCK = [67, 71, 74];
const A_ROCK = [64, 69, 73];

const slowRockBars = [
  slowRockBar([[50, 4, D_ROCK]]),
  slowRockBar([[47, 3, BM_ROCK]]),
  slowRockBar([[43, 4, G_ROCK]]),
  slowRockBar([[45, 4, A_ROCK]]),
  slowRockBar([[50, 4, D_ROCK]]),
  slowRockBar([[47, 3, BM_ROCK]]),
  slowRockBar([
    [43, 4, G_ROCK],
    [45, 4, A_ROCK],
  ]),
  { right: [D_ROCK, ...hold(11)], left: [50, 57, 62, 66, ...hold(8)] },
];
const slowRockD = {
  right: slowRockBars.flatMap((b) => b.right),
  left: slowRockBars.flatMap((b) => b.left),
};

/* ------------------------------------------------------------------ */
/* Tiểu phẩm tự soạn                                                    */
/* ------------------------------------------------------------------ */

/** Tay trái kiểu "bass – hợp âm" móc đơn: gốc, hợp âm, lặng, hợp âm × 2 (bass thứ hai khác). */
const bassChord = (r1: number, r2: number, chord: number[]): Beat[] => [
  r1,
  chord,
  null,
  chord,
  r2,
  chord,
  null,
  chord,
];

/** Đèn bên hiên — Đô trưởng có màu: I–I7–IV–iv, át phụ III7 → vi, kết ii–V7–I. */
const lantern = {
  right: [
    ...[67, 64, _, _, 72, _, 71, 69], // C
    ...[70, _, _, 67, _, _, 64, _], // C7
    ...[65, 69, _, 72, _, _, 74, 72], // F
    ...[68, _, _, 67, _, 65, _, _], // Fm
    ...[64, _, _, 67, _, _, 72, _], // C
    ...[71, _, 68, _, 71, _, 74, _], // E7
    ...[72, _, _, 69, _, _, 64, _], // Am
    ...[65, 69, _, 74, 71, _, 67, 65], // Dm – G7
    ...[64, 62, 60, _, _, _, _, _], // C
  ] as Beat[],
  left: [
    ...bassChord(48, 43, [48, 52, 55]), // C
    ...bassChord(48, 46, [48, 52, 58]), // C7 (bass xuống B♭)
    ...bassChord(41, 45, [48, 53, 57]), // F
    ...bassChord(41, 44, [48, 53, 56]), // Fm
    ...bassChord(48, 43, [48, 52, 55]), // C
    ...bassChord(40, 44, [50, 52, 56]), // E7
    ...bassChord(45, 40, [48, 52, 57]), // Am
    ...[50, [53, 57, 62], null, [53, 57, 62], 43, [50, 53, 59], null, [50, 53, 59]], // Dm – G7
    ...[48, [52, 55, 60], _, _, _, _, _, _], // C
  ] as Beat[],
};

/** Qua bờ sông — Mi giáng trưởng, bass đi xuống E♭–D–C rồi A♭–G, kết V7–I. */
const river = {
  right: [
    ...[67, _, _, 68, 70, _, 75, _], // E♭
    ...[74, _, _, 72, 70, _, _, _], // B♭/D
    ...[null, 67, 70, _, 72, _, 70, 67], // Cm
    ...[68, _, _, 72, _, _, 75, _], // A♭
    ...[75, _, _, 74, 72, _, 70, _], // E♭/G
    ...[72, _, _, 68, _, _, 72, _], // A♭
    ...[70, _, _, 68, 67, _, 65, _], // B♭7
    ...[63, ...hold(7)], // E♭
  ] as Beat[],
  left: [
    ...[39, 46, 51, 55, 51, 46, 51, 46], // E♭
    ...[38, 46, 53, 58, 53, 46, 53, 46], // B♭/D
    ...[36, 43, 48, 51, 48, 43, 48, 43], // Cm
    ...[44, 51, 56, 60, 56, 51, 56, 51], // A♭
    ...[43, 51, 55, 58, 55, 51, 55, 51], // E♭/G
    ...[44, 51, 56, 60, 56, 51, 56, 51], // A♭
    ...[46, 53, 56, 62, 56, 53, 56, 53], // B♭7
    ...[39, 46, 51, 55, 58, _, _, _], // E♭
  ] as Beat[],
};

/** Về nhà — Rê thứ, nốt dẫn C♯ trong A7 → Dm. */
const evening = {
  right: [
    ...[69, _, _, 65, 62, _, 65, 69], // Dm
    ...[70, _, 69, 67, _, _, 62, _], // Gm
    ...[64, 67, _, 72, _, _, 70, 69], // C
    ...[69, _, _, 67, 65, _, _, _], // F
    ...[null, 65, 70, _, 74, _, 72, 70], // B♭
    ...[74, _, _, 70, _, _, 67, _], // Gm
    ...[69, _, _, 73, _, _, 76, 73], // A7
    ...[74, ...hold(7)], // Dm
  ] as Beat[],
  left: [
    ...[38, _, [53, 57, 62], _, 45, _, [53, 57, 62], _], // Dm
    ...[43, _, [55, 58, 62], _, 50, _, [55, 58, 62], _], // Gm
    ...[48, _, [52, 55, 60], _, 43, _, [52, 55, 60], _], // C
    ...[41, _, [53, 57, 60], _, 48, _, [53, 57, 60], _], // F
    ...[46, _, [53, 58, 62], _, 41, _, [53, 58, 62], _], // B♭
    ...[43, _, [55, 58, 62], _, 50, _, [55, 58, 62], _], // Gm
    ...[45, _, [52, 55, 61], _, 40, _, [52, 55, 61], _], // A7
    ...[38, _, [53, 57, 62], _, _, _, _, _], // Dm
  ] as Beat[],
};

/* ------------------------------------------------------------------ */
/* Sách                                                                 */
/* ------------------------------------------------------------------ */

/** Bài tập và tiểu phẩm nguyên tác, xếp theo tuần lộ trình. */
export const lessonBook: readonly BookLesson[] = [
  {
    id: 'fifths-sharp',
    title: 'Khởi động · Vòng quãng 5 phía thăng: G – D – A',
    week: 1,
    bpm: 72,
    keyLabel: 'Sol trưởng · Rê trưởng · La trưởng',
    keySignature: 0,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Đi theo vòng quãng 5, mỗi tone mới thêm một dấu thăng: G có F♯, D thêm C♯, A thêm G♯. Mẫu cung–cung–nửa cung–cung–cung–cung–nửa cung vẫn giữ nguyên, chỉ đổi phím đen. Hợp âm I rải R–3–5–8 cho tay quen thế bấm trước khi vào drill.',
    steps: [
      'Đọc trước dấu thăng của tone, đặt tay lên các phím đen cần dùng trước khi đàn.',
      'Gam hai tay song song, móc đơn đều ở 60 BPM; luồn ngón cái không làm lệch phách.',
      'Ô 3: rải hợp âm I tay phải, tay trái rải R–5–8–10. Ô 4: bấm hợp âm I và nghe cho đủ trường độ.',
      'Đạt sạch thì nâng lên 72–84 BPM, rồi nối liền G → D → A không dừng.',
    ],
    check: 'Đàn liền 12 ô nhịp ở 72 BPM, đúng mọi phím đen, nói được tên dấu thăng của từng tone.',
    right: sharpSide.right,
    left: sharpSide.left,
    fingers: { right: sharpSide.fr, left: sharpSide.fl },
  },
  {
    id: 'fifths-flat',
    title: 'Khởi động · Vòng quãng 5 phía giáng: F – B♭ – E♭',
    week: 1,
    bpm: 72,
    keyLabel: 'Fa trưởng · Si giáng trưởng · Mi giáng trưởng',
    keySignature: 0,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Phía giáng mỗi tone thêm một dấu giáng: F có B♭, B♭ thêm E♭, E♭ thêm A♭. Tone giáng bắt đầu bằng ngón 4 (B♭) hoặc 3 (E♭) ở tay phải để ngón cái luôn rơi vào phím trắng.',
    steps: [
      'Tập riêng thế ngón đầu gam: B♭ tay phải 4–1–2–3–1–2–3–4, E♭ tay phải 3–1–2–3–4–1–2–3.',
      'Gam hai tay song song ở 60 BPM, chú ý chỗ hai tay đổi ngón không cùng lúc.',
      'Rải hợp âm I và bấm hợp âm I như bài phía thăng.',
      'Ghép F → B♭ → E♭ liền mạch, rồi thử tự làm thêm A♭ theo cùng mẫu.',
    ],
    check: 'Đàn liền 12 ô nhịp ở 72 BPM, ngón cái không chạm phím đen nào.',
    right: flatSide.right,
    left: flatSide.left,
    fingers: { right: flatSide.fr, left: flatSide.fl },
  },
  {
    id: 'harmonic-minor',
    title: 'Khởi động · Gam thứ hòa âm Am – Em – Dm',
    week: 2,
    bpm: 66,
    keyLabel: 'La thứ · Mi thứ · Rê thứ',
    keySignature: 0,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Gam thứ hòa âm nâng bậc 7 lên nửa cung (G♯ trong Am, D♯ trong Em, C♯ trong Dm) để có nốt dẫn đi lên chủ âm. Nhờ nốt dẫn, hợp âm bậc V thành trưởng/7 (E7, B7, A7) và kết V7 → i nghe "về nhà" rõ ràng. Quãng 6–7 là quãng 2 tăng — nghe hơi "phương Đông".',
    steps: [
      'Hát chậm 6 nốt cuối của gam, nhấn vào quãng 2 tăng (F–G♯ ở Am) trước khi đàn.',
      'Gam hai tay song song, móc đơn ở 60 BPM.',
      'Ô kết: i – iv – V7 – i mỗi hợp âm 2 phách. Nghe nốt dẫn trong V7 đi lên chủ âm ở hợp âm i.',
      'Nối Am → Em → Dm, rồi thử tự làm Bm và Gm.',
    ],
    check: 'Đàn đủ 9 ô nhịp, đúng nốt dẫn ♯7 cả lúc đi lên và đi xuống, kết V7 → i không ngắt.',
    right: harmonicMinor.right,
    left: harmonicMinor.left,
    fingers: { right: harmonicMinor.fr, left: harmonicMinor.fl },
  },
  {
    id: 'ballad-g-em',
    title: 'Mẫu đệm · Ballad rải ở Sol trưởng và Mi thứ',
    week: 3,
    bpm: 66,
    keyLabel: 'Sol trưởng · Mi thứ',
    keySignature: 1,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Ballad rải: tay trái chạy 8 móc đơn R–5–8–10–8–5–8–5, tay phải giữ hợp âm ở phách 1 và 3. Hàng 1 là G–Em–C–D (1–6–4–5 ở G), hàng 2 sang Mi thứ: Em–Am–B7–Em (i–iv–V7–i). G và Em chung hóa biểu một dấu thăng — là giọng song song.',
    steps: [
      'Tay trái riêng, đếm "1 và 2 và…", nốt quãng 10 nhẹ hơn nốt gốc.',
      'Tay phải chỉ bấm hợp âm phách 1 và 3, giữ đủ 2 phách, đổi thế gần nhất.',
      'Ghép hai tay từng 2 ô nhịp. Chú ý B7 có D♯ — nốt dẫn về Em.',
      'Thử hát một giai điệu tự nghĩ trên vòng đệm.',
    ],
    check: 'Chơi 8 ô nhịp ở 66 BPM, tay trái đều không dồn, nghe rõ lúc chuyển từ G sang Em.',
    right: balladGEm.right,
    left: balladGEm.left,
  },
  {
    id: 'bass-walkdown',
    title: 'Mẫu đệm · Bass chạy xuống C – C/B – Am – Am/G – F',
    week: 4,
    bpm: 76,
    keyLabel: 'Đô trưởng',
    keySignature: 0,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Hợp âm có dấu "/" chỉ nốt bass: C/B là hợp âm C trên bass Si. Tay phải gần như đứng yên trên C–Am, tay trái đi xuống từng bậc C–B–A–G–F–E rồi D–G về C. Tay phải đánh nhịp 3+3+2 (phách 1, "và" của 2, phách 4) — kiểu nhịp rất hay gặp trong pop.',
    steps: [
      'Tay trái riêng: quãng 8 đi xuống từng bậc, mỗi ô nhịp một nốt.',
      'Tay phải riêng: đếm "1 và 2 và 3 và 4 và", đánh ở 1, "và" của 2 và 4.',
      'Ghép hai tay, giữ tay phải thật ít di chuyển.',
      'Dịch giọng sang G (G – G/F♯ – Em – Em/D – C) và D.',
    ],
    check: 'Chơi 8 ô nhịp ở 76 BPM, bass xuống liền mạch, tay phải đúng nhịp 3+3+2.',
    right: walkdown.right,
    left: walkdown.left,
  },
  {
    id: 'pop-syncopation-f',
    title: 'Mẫu đệm · Pop móc nhịp ở Fa trưởng',
    week: 4,
    bpm: 84,
    keyLabel: 'Fa trưởng',
    keySignature: -1,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Đảo phách (móc nhịp): nốt đánh vào nửa sau của phách rồi ngân qua phách mạnh. Ở đây tay phải đánh hợp âm ở "và" của phách 2 và đánh trước hợp âm ô sau ở "và" của phách 4. Tay trái vẫn đánh đúng phách 1, 3, 4 để giữ nhịp. Vòng: F–C–Dm–B♭ (1–5–6–4).',
    steps: [
      'Vỗ tay nhịp tay phải trong khi đếm to "1 và 2 và 3 và 4 và".',
      'Tay trái riêng: gốc ở phách 1 và 3, quãng 8 ở phách 4.',
      'Ghép chậm ở 60 BPM. Hợp âm đánh trước ở "và" của 4 phải giữ qua phách 1 — không đánh lại.',
      'Lên 84 BPM, rồi thử dùng nhịp này cho bài pop quen.',
    ],
    check: 'Chơi 8 ô nhịp ở 84 BPM, hợp âm đổi trước phách 1 nhưng bass vẫn vào đúng phách 1.',
    right: popF.right,
    left: popF.left,
  },
  {
    id: 'slowrock-d',
    title: 'Mẫu đệm · Slow rock 12/8 ở Rê trưởng',
    week: 5,
    bpm: 56,
    keyLabel: 'Rê trưởng',
    keySignature: 2,
    timeSignature: '12/8',
    subdivision: 3,
    theory:
      'Nhịp 12/8 có 4 phách, mỗi phách là nốt đen chấm dôi chia 3 móc đơn. Tay phải đánh hợp âm đủ 12 móc đơn, nhấn nốt đầu mỗi phách; tay trái rải R–5–8 rồi 10–8–5. Vòng D–Bm–G–A (1–6–4–5).',
    steps: [
      'Đếm "1-2-3, 2-2-3, 3-2-3, 4-2-3" và vỗ tay nhấn số đầu.',
      'Tay phải riêng: 12 hợp âm mỗi ô nhịp, cổ tay thả lỏng, chỉ nhấn nhẹ đầu phách.',
      'Tay trái riêng: lên R–5–8, xuống 10–8–5. Ô 7 đổi G → A giữa ô nhịp.',
      'Ghép ở 48 BPM rồi lên 56–66 BPM.',
    ],
    check: 'Chơi 8 ô nhịp ở 56 BPM, mỗi phách đều 3 móc đơn, không bị thành nhịp 4/4.',
    right: slowRockD.right,
    left: slowRockD.left,
  },
  {
    id: 'lantern',
    title: 'Tiểu phẩm · Đèn bên hiên',
    week: 6,
    bpm: 72,
    keyLabel: 'Đô trưởng (có hợp âm mượn)',
    keySignature: 0,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Màu sắc trong giọng trưởng: C → C7 (thêm B♭) dẫn sang F, rồi F → Fm (A♭ mượn từ Đô thứ) trước khi về C. E7 là át phụ của Am (G♯ đi lên A). Giai điệu dùng nốt đen chấm dôi và đảo phách: nốt vào ở "và" rồi ngân qua phách sau.',
    steps: [
      'Tay trái: bass – hợp âm – lặng – hợp âm, nhấc tay ở ô lặng cho tiếng gọn.',
      'Tay phải: đếm móc đơn, giữ đủ 3 ô cho nốt chấm dôi. Hát các nốt B♭, A♭, G♯ trước khi đàn.',
      'Ghép từng 2 ô nhịp ở 56 BPM, rồi đủ bài ở 72 BPM.',
    ],
    check: 'Chơi trọn 9 ô nhịp, nghe rõ chỗ "buồn" ở Fm và chỗ "kéo" của E7 về Am.',
    right: lantern.right,
    left: lantern.left,
  },
  {
    id: 'river',
    title: 'Tiểu phẩm · Qua bờ sông',
    week: 7,
    bpm: 76,
    keyLabel: 'Mi giáng trưởng',
    keySignature: -3,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Mi giáng trưởng có 3 dấu giáng (B♭, E♭, A♭). Bass đi xuống E♭–D–C bằng hợp âm đảo B♭/D, rồi A♭–G (E♭/G) và kết B♭7 → E♭ (V7–I). Giai điệu có nốt chấm dôi, đảo phách (vào ở "và" và ngân qua phách mạnh) và một ô bắt đầu bằng dấu lặng.',
    steps: [
      'Tay trái rải 8 móc đơn, nốt bass đầu ô phải rõ nhất — nghe đường bass đi xuống.',
      'Tay phải: tập riêng ô 3 (bắt đầu bằng lặng) và ô 4, 6 (đảo phách).',
      'Ghép chậm 60 BPM, rồi 76 BPM. Giữ tay trái nhẹ hơn giai điệu.',
    ],
    check: 'Chơi trọn 8 ô nhịp ở 76 BPM, vào đúng sau dấu lặng ở ô 3, đúng mọi nốt giáng.',
    right: river.right,
    left: river.left,
  },
  {
    id: 'evening',
    title: 'Tiểu phẩm · Về nhà',
    week: 8,
    bpm: 66,
    keyLabel: 'Rê thứ',
    keySignature: -1,
    timeSignature: '4/4',
    subdivision: 2,
    theory:
      'Rê thứ chung hóa biểu với Fa trưởng (một dấu B♭). Vòng Dm–Gm–C–F–B♭–Gm–A7–Dm đi qua giọng trưởng song song rồi về giọng thứ bằng A7 → Dm: nốt C♯ (bậc 7 nâng) là nốt dẫn lên D. Tay trái kiểu bass – hợp âm theo nốt đen.',
    steps: [
      'Tay trái: bass phách 1 và 3, hợp âm phách 2 và 4.',
      'Tay phải: đếm móc đơn, ô 5 bắt đầu bằng dấu lặng, ô 2 và ô 5 có đảo phách.',
      'Ô 7–8: nghe C♯ trong giai điệu và trong tay trái cùng đi lên D.',
      'Đàn trọn bài hai lượt; lượt sau hát giai điệu cùng tay trái.',
    ],
    check:
      'Chơi trọn 8 ô nhịp ở 66 BPM và hát được giai điệu trên phần đệm, kết A7 → Dm không ngắt.',
    right: evening.right,
    left: evening.left,
  },
];

/** Bài mới nhất mở từ tuần `week` trở về trước (bài đầu nếu chưa tới). */
export function lessonForWeek(week: number) {
  return [...lessonBook].reverse().find((lesson) => lesson.week <= week) ?? lessonBook[0]!;
}

export type LessonHand = 'both' | 'right' | 'left';

/** Nốt bấm MỚI trong 1 ô (lặng và `~` ngân tiếp → rỗng). */
export function lessonNotes(beat: BookLesson['right'][number]): readonly number[] {
  if (typeof beat === 'number') return [beat];
  if (beat === null || beat === LESSON_HOLD) return [];
  return beat;
}

/** Số ô mỗi phách (mặc định 1). */
export function lessonSubdivision(lesson: BookLesson): 1 | 2 | 3 {
  return lesson.subdivision ?? 1;
}

/** Số ô mỗi ô nhịp (4/4 × 2 = 8, 12/8 × 3 = 12…). */
export function lessonCellsPerBar(lesson: BookLesson): number {
  return LESSON_BEATS_PER_BAR[lesson.timeSignature] * lessonSubdivision(lesson);
}

/** Số phách mỗi ô — truyền làm `beatsPerChord` khi phát theo từng ô (`lessonSequence`). */
export function lessonBeatsPerCell(lesson: BookLesson): number {
  return 1 / lessonSubdivision(lesson);
}

/** Nốt bấm theo từng ô (1 ô = 1/subdivision phách); ô `~` và ô lặng trả về rỗng. */
export function lessonSequence(lesson: BookLesson, hand: LessonHand) {
  return lesson.right.map((beat, i) => [
    ...(hand === 'left' ? [] : lessonNotes(beat)),
    ...(hand === 'right' ? [] : lessonNotes(lesson.left[i] ?? null)),
  ]);
}

/** Một nốt/hợp âm có trường độ: bắt đầu ở ô `start`, dài `cells` ô (gộp các ô `~`). */
export interface LessonEvent {
  hand: 'right' | 'left';
  start: number;
  cells: number;
  notes: readonly number[];
}

/** Danh sách nốt có trường độ (gộp `~`) — dùng để phát đúng độ ngân hoặc vẽ nốt dài. */
export function lessonEvents(lesson: BookLesson, hand: LessonHand = 'both'): LessonEvent[] {
  const hands = hand === 'both' ? (['right', 'left'] as const) : ([hand] as const);
  const out: LessonEvent[] = [];
  for (const h of hands) {
    let current: LessonEvent | undefined;
    for (let i = 0; i < lesson[h].length; i++) {
      const cell = lesson[h][i] ?? null;
      if (cell === LESSON_HOLD) {
        if (current) current.cells += 1;
        continue;
      }
      const notes = lessonNotes(cell);
      current = notes.length > 0 ? { hand: h, start: i, cells: 1, notes } : undefined;
      if (current) out.push(current);
    }
  }
  return out.sort((a, b) => a.start - b.start || (a.hand === 'right' ? -1 : 1));
}
