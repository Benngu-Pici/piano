import { lessonCellsPerBar, lessonEvents, lessonSubdivision, type BookLesson } from '@/content';

/**
 * Bố cục nhịp + chính tả cho bản nhạc giáo trình (thuần, không React — để test được).
 * Ô (cell) = 1/subdivision phách. Mỗi nốt/lặng được tách theo vạch nhịp và theo phách
 * thành các "chunk" có giá trị ghi được (tròn/trắng/đen/móc đơn, chấm dôi, chùm ba).
 */

export type ScoreHand = 'right' | 'left';
export type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth';
/** -1 giáng, 0 bình, 1 thăng. */
export type Alter = -1 | 0 | 1;

export interface Meter {
  /** Ô mỗi phách. */
  sub: 1 | 2 | 3;
  beatsPerBar: number;
  cellsPerBar: number;
  /** 12/8: phách = đen chấm dôi, ô = móc đơn thường (không ghi số 3). */
  compound: boolean;
  /** Chia 3 trong nhịp đơn (4/4, 3/4) → chùm ba có số 3. */
  triplet: boolean;
}

export interface ScoreNote {
  midi: number;
  /** Vị trí trên khuông: 0 = dòng kẻ dưới cùng, mỗi bậc = nửa khoảng. */
  pos: number;
  alter: Alter;
  /** Dấu hóa cần ghi (null = không ghi). 0 = dấu bình. */
  accidental: Alter | null;
}

export interface ScoreChunk {
  hand: ScoreHand;
  bar: number;
  /** Ô bắt đầu trong ô nhịp. */
  offset: number;
  cells: number;
  value: NoteValue;
  dotted: boolean;
  triplet: boolean;
  rest: boolean;
  /** Lặng nguyên ô nhịp (vẽ dấu lặng tròn giữa ô). */
  wholeBarRest: boolean;
  notes: ScoreNote[];
  tieFromPrev: boolean;
  tieToNext: boolean;
  finger?: number;
  /** Nhóm gạch nối (index trong danh sách chunk cùng tay); undefined = cờ đơn/không đuôi. */
  beam?: number;
}

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11] as const;
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6] as const;
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3] as const;
const WHITE_PCS = new Set<number>(LETTER_PC);
/** Mi4 (dòng dưới khóa Sol) và Sol2 (dòng dưới khóa Fa) theo chỉ số bậc tuyệt đối oct*7+letter. */
const STAFF_BOTTOM = { right: 5 * 7 + 2, left: 3 * 7 + 4 } as const;

/** Vị trí dấu hóa đầu dòng trên khóa Sol; khóa Fa thấp hơn 2 bậc. */
export const KEY_SIG_POSITIONS = {
  sharp: [8, 5, 9, 6, 3, 7, 4],
  flat: [4, 7, 3, 6, 2, 5, 1],
} as const;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Dấu hóa của 7 chữ nốt (C..B) theo hóa biểu k (−7..7). */
export function keyAlters(k: number): Alter[] {
  const alters: Alter[] = [0, 0, 0, 0, 0, 0, 0];
  const order = k >= 0 ? SHARP_ORDER : FLAT_ORDER;
  for (let i = 0; i < Math.min(7, Math.abs(k)); i++) alters[order[i]!] = k >= 0 ? 1 : -1;
  return alters;
}

function diatonicPcs(k: number): Map<number, number> {
  const alters = keyAlters(k);
  const out = new Map<number, number>();
  LETTER_PC.forEach((pc, letter) => out.set(mod12(pc + alters[letter]!), letter));
  return out;
}

/** Giọng (hóa biểu) khớp nhất với tập cao độ trong 1 ô nhịp; hòa thì gần hóa biểu của bài. */
export function inferBarKey(pcs: ReadonlySet<number>, lessonKey: number): number {
  if (pcs.size === 0) return lessonKey;
  let best = lessonKey;
  let bestScore = Infinity;
  for (let k = -7; k <= 7; k++) {
    const scale = diatonicPcs(k);
    let misses = 0;
    for (const pc of pcs) if (!scale.has(pc)) misses++;
    const score = misses * 100 + Math.abs(k - lessonKey) * 2 + (Math.abs(k) > 6 ? 1 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

/** Chính tả 1 pitch class trong giọng k: nốt trong gam giữ tên gam; nốt ngoài gam ưu tiên chữ chưa dùng. */
export function spellPc(
  pc: number,
  k: number,
  barPcs: ReadonlySet<number>,
): { letter: number; alter: Alter } {
  const scale = diatonicPcs(k);
  const diatonic = scale.get(pc);
  if (diatonic !== undefined) return { letter: diatonic, alter: keyAlters(k)[diatonic]! };
  const used = new Set<number>();
  for (const other of barPcs) {
    const letter = scale.get(other);
    if (other !== pc && letter !== undefined) used.add(letter);
  }
  let best: { letter: number; alter: Alter } | null = null;
  let bestCost = Infinity;
  for (let letter = 0; letter < 7; letter++) {
    for (const alter of [-1, 0, 1] as const) {
      if (mod12(LETTER_PC[letter]! + alter) !== pc) continue;
      if (alter !== 0 && WHITE_PCS.has(pc)) continue; // tránh C♭/F♭/E♯/B♯ khi không thuộc gam
      const cost =
        (used.has(letter) ? 2 : 0) + (alter !== 0 && alter !== (k >= 0 ? 1 : -1) ? 1 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = { letter, alter };
      }
    }
  }
  return best ?? { letter: 0, alter: 0 };
}

export function lessonMeter(lesson: BookLesson): Meter {
  const sub = lessonSubdivision(lesson);
  const cellsPerBar = lessonCellsPerBar(lesson);
  const compound = lesson.timeSignature === '12/8';
  return {
    sub,
    beatsPerBar: cellsPerBar / sub,
    cellsPerBar,
    compound,
    triplet: sub === 3 && !compound,
  };
}

interface Duration {
  offset: number;
  cells: number;
  value: NoteValue;
  dotted: boolean;
  triplet: boolean;
}

function valueOf(cells: number, m: Meter): Omit<Duration, 'offset' | 'cells'> {
  if (m.compound) {
    const table: Record<number, [NoteValue, boolean]> = {
      1: ['eighth', false],
      2: ['quarter', false],
      3: ['quarter', true],
      4: ['half', false],
      6: ['half', true],
      12: ['whole', true],
    };
    const [value, dotted] = table[cells] ?? ['quarter', false];
    return { value, dotted, triplet: false };
  }
  if (m.triplet && cells < 3) {
    return { value: cells === 1 ? 'eighth' : 'quarter', dotted: false, triplet: true };
  }
  const quarters = cells / m.sub;
  const table: Record<string, [NoteValue, boolean]> = {
    '0.5': ['eighth', false],
    '1': ['quarter', false],
    '1.5': ['quarter', true],
    '2': ['half', false],
    '3': ['half', true],
    '4': ['whole', false],
  };
  const [value, dotted] = table[String(quarters)] ?? ['quarter', false];
  return { value, dotted, triplet: false };
}

/** Tách đoạn [offset, offset+cells) trong 1 ô nhịp thành các giá trị ghi được, không che phách. */
export function decompose(offset: number, cells: number, m: Meter): Duration[] {
  const out: Duration[] = [];
  const end = offset + cells;
  let pos = offset;
  while (pos < end) {
    const beatStart = Math.floor(pos / m.sub) * m.sub;
    let take: number;
    if (pos === beatStart && end - pos >= m.sub) {
      const beats = Math.floor((end - pos) / m.sub);
      const allowed = m.compound ? [4, 2, 1] : [4, 3, 2, 1];
      const b = allowed.find((x) => x <= beats) ?? 1;
      take = b * m.sub;
      // Đen chấm dôi (móc đơn): phách + nửa phách, bắt đầu đúng phách.
      if (!m.compound && m.sub === 2 && b === 1 && end - pos >= 3) take = 3;
    } else {
      take = Math.min(end, beatStart + m.sub) - pos;
    }
    out.push({ offset: pos, cells: take, ...valueOf(take, m) });
    pos += take;
  }
  return out;
}

interface Segment {
  start: number;
  cells: number;
  notes: readonly number[] | null;
}

function handSegments(lesson: BookLesson, hand: ScoreHand): Segment[] {
  const total = lesson[hand].length;
  const out: Segment[] = [];
  let cursor = 0;
  for (const ev of lessonEvents(lesson, hand)) {
    if (ev.start > cursor) out.push({ start: cursor, cells: ev.start - cursor, notes: null });
    out.push({ start: ev.start, cells: ev.cells, notes: ev.notes });
    cursor = ev.start + ev.cells;
  }
  if (cursor < total) out.push({ start: cursor, cells: total - cursor, notes: null });
  return out;
}

/** Chính tả + vị trí khuông cho từng nốt, khóa theo ô nhịp bắt đầu. */
function spellBars(lesson: BookLesson, m: Meter) {
  const bars = Math.ceil(lesson.right.length / m.cellsPerBar);
  const pcsByBar = Array.from({ length: bars }, () => new Set<number>());
  for (const ev of lessonEvents(lesson)) {
    const bar = Math.floor(ev.start / m.cellsPerBar);
    for (const n of ev.notes) pcsByBar[bar]!.add(mod12(n));
  }
  return pcsByBar.map((pcs) => {
    const k = inferBarKey(pcs, lesson.keySignature);
    const cache = new Map<number, { letter: number; alter: Alter }>();
    return (midi: number) => {
      const pc = mod12(midi);
      let s = cache.get(pc);
      if (!s) {
        s = spellPc(pc, k, pcs);
        cache.set(pc, s);
      }
      const octave = Math.floor((midi - s.alter) / 12);
      return { step: octave * 7 + s.letter, alter: s.alter };
    };
  });
}

/** Toàn bộ chunk của 1 tay theo thứ tự thời gian (đã có dấu hóa, dấu nối, gạch nối). */
export function layoutHand(lesson: BookLesson, hand: ScoreHand): ScoreChunk[] {
  const m = lessonMeter(lesson);
  const spellers = spellBars(lesson, m);
  const sigAlters = keyAlters(lesson.keySignature);
  const fingers = lesson.fingers?.[hand];
  const chunks: ScoreChunk[] = [];

  for (const seg of handSegments(lesson, hand)) {
    const speller = spellers[Math.floor(seg.start / m.cellsPerBar)]!;
    const spelled = (seg.notes ?? []).map((midi) => ({ midi, ...speller(midi) }));
    let pos = seg.start;
    const end = seg.start + seg.cells;
    const first = chunks.length;
    while (pos < end) {
      const bar = Math.floor(pos / m.cellsPerBar);
      const barStart = bar * m.cellsPerBar;
      const pieceEnd = Math.min(end, barStart + m.cellsPerBar);
      const offset = pos - barStart;
      const len = pieceEnd - pos;
      if (seg.notes === null && offset === 0 && len === m.cellsPerBar) {
        chunks.push({
          hand,
          bar,
          offset,
          cells: len,
          value: 'whole',
          dotted: false,
          triplet: false,
          rest: true,
          wholeBarRest: true,
          notes: [],
          tieFromPrev: false,
          tieToNext: false,
        });
      } else {
        for (const d of decompose(offset, len, m)) {
          chunks.push({
            hand,
            bar,
            ...d,
            rest: seg.notes === null,
            wholeBarRest: false,
            notes: spelled.map((n) => ({
              midi: n.midi,
              pos: n.step - STAFF_BOTTOM[hand],
              alter: n.alter,
              accidental: null,
            })),
            tieFromPrev: seg.notes !== null && chunks.length > first,
            tieToNext: false,
          });
        }
      }
      pos = pieceEnd;
    }
    if (seg.notes !== null) {
      for (let i = first; i < chunks.length - 1; i++) chunks[i]!.tieToNext = true;
      const finger = fingers?.[seg.start];
      if (finger) chunks[first]!.finger = finger;
    }
  }

  // Dấu hóa: theo hóa biểu, nhớ trong ô nhịp, theo từng dòng/khe.
  let state = new Map<number, Alter>();
  let currentBar = -1;
  for (const chunk of chunks) {
    if (chunk.bar !== currentBar) {
      currentBar = chunk.bar;
      state = new Map();
    }
    if (chunk.rest || chunk.tieFromPrev) continue;
    for (const note of chunk.notes) {
      const step = note.pos + STAFF_BOTTOM[hand];
      const current = state.get(step) ?? sigAlters[((step % 7) + 7) % 7]!;
      if (note.alter !== current) {
        note.accidental = note.alter;
        state.set(step, note.alter);
      }
    }
  }

  assignBeams(chunks, m);
  return chunks;
}

function assignBeams(chunks: ScoreChunk[], m: Meter) {
  const groups: number[][] = [];
  let current: number[] = [];
  let key = '';
  const flush = () => {
    if (current.length > 0) groups.push(current);
    current = [];
  };
  chunks.forEach((c, i) => {
    if (c.rest || c.value !== 'eighth') {
      flush();
      key = '';
      return;
    }
    const k = `${c.bar}:${Math.floor(c.offset / m.sub)}`;
    if (k !== key) flush();
    key = k;
    current.push(i);
  });
  flush();

  // 4/4 móc đơn: gộp 2 phách đầy (1–2, 3–4) thành 1 nhóm 4 nốt.
  const merged: number[][] = [];
  for (const g of groups) {
    const prev = merged[merged.length - 1];
    const head = chunks[g[0]!]!;
    if (
      prev &&
      m.sub === 2 &&
      m.beatsPerBar === 4 &&
      prev.length === 2 &&
      g.length === 2 &&
      chunks[prev[0]!]!.bar === head.bar &&
      chunks[prev[0]!]!.offset % 4 === 0 &&
      head.offset === chunks[prev[0]!]!.offset + 2 &&
      prev[1]! + 1 === g[0]
    ) {
      prev.push(...g);
    } else {
      merged.push([...g]);
    }
  }
  for (const g of merged) {
    if (g.length < 2) continue;
    for (const i of g) chunks[i]!.beam = g[0];
  }
}
