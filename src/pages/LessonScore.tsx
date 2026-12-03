import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { strings, t, type BookLesson } from '@/content';
import {
  KEY_SIG_POSITIONS,
  layoutHand,
  lessonMeter,
  type Alter,
  type Meter,
  type ScoreChunk,
  type ScoreHand,
} from './lessonScoreLayout';

/* Đơn vị SVG: khoảng cách 2 dòng kẻ = 10. Dòng trên cùng của khuông ở y = 0. */
const y = (pos: number) => 40 - 5 * pos;
const STAFF_LEFT = 6;
const CLEF_W = 38;
const KEY_ACC_W = 9;
const BAR_PAD_L = 18;
const BAR_PAD_R = 8;
const STEM = 32;
const MIDDLE = 20;
/** Bề rộng nội dung mỗi dòng khi màn đủ rộng (desktop, in giấy). */
const WIDE_TARGET = 640;
/** Dưới ngưỡng này (px) chỉ vẽ 1 ô nhịp mỗi dòng cho dễ đọc trên điện thoại. */
const WIDE_MIN_PX = 520;

const cellWidth = (m: Meter) => (m.sub === 1 ? 42 : m.sub === 2 ? 30 : 24);

function headerWidth(keySignature: number, m: Meter, first: boolean) {
  const time = first ? (m.compound ? 34 : 22) + 4 : 0;
  return STAFF_LEFT + 8 + CLEF_W + Math.abs(keySignature) * KEY_ACC_W + time + 6;
}

interface SystemGeom {
  index: number;
  firstBar: number;
  bars: number;
  header: number;
  barW: number;
  cellW: number;
  width: number;
}

function systemsFor(lesson: BookLesson, m: Meter, wide: boolean) {
  const totalBars = Math.ceil(lesson.right.length / m.cellsPerBar);
  const barNat = BAR_PAD_L + m.cellsPerBar * cellWidth(m) + BAR_PAD_R;
  const perSystem = wide ? Math.max(1, Math.floor(WIDE_TARGET / barNat)) : 1;
  const fullW = headerWidth(lesson.keySignature, m, true) + perSystem * barNat;
  const systems: SystemGeom[] = [];
  for (let firstBar = 0, index = 0; firstBar < totalBars; firstBar += perSystem, index++) {
    const header = headerWidth(lesson.keySignature, m, index === 0);
    const barW = (fullW - header) / perSystem;
    const bars = Math.min(perSystem, totalBars - firstBar);
    systems.push({
      index,
      firstBar,
      bars,
      header,
      barW,
      cellW: (barW - BAR_PAD_L - BAR_PAD_R) / m.cellsPerBar,
      width: header + bars * barW,
    });
  }
  return { systems, fullW, totalBars };
}

/* ------------------------------------------------------------------ */
/* Ký hiệu                                                              */
/* ------------------------------------------------------------------ */

function Accidental({ alter, x, cy }: { alter: Alter; x: number; cy: number }) {
  if (alter === 1) {
    return (
      <g stroke="currentColor">
        <path
          d={`M${x - 2} ${cy - 9}V${cy + 10}M${x + 2} ${cy - 10}V${cy + 9}`}
          strokeWidth="1.1"
        />
        <path
          d={`M${x - 5} ${cy - 1.5}L${x + 5} ${cy - 4.5}M${x - 5} ${cy + 4.5}L${x + 5} ${cy + 1.5}`}
          strokeWidth="2.2"
        />
      </g>
    );
  }
  if (alter === -1) {
    return (
      <g stroke="currentColor" fill="none">
        <path d={`M${x - 3} ${cy - 13}V${cy + 4}`} strokeWidth="1.2" />
        <path
          d={`M${x - 3} ${cy + 4}C${x + 1} ${cy + 1} ${x + 6} ${cy - 3} ${x + 3} ${cy - 5}C${x + 1} ${cy - 6.5} ${x - 1} ${cy - 4} ${x - 3} ${cy - 2}`}
          strokeWidth="1.6"
        />
      </g>
    );
  }
  return (
    <g stroke="currentColor">
      <path
        d={`M${x - 3} ${cy - 10}V${cy + 3.5}M${x + 3} ${cy - 3.5}V${cy + 10}`}
        strokeWidth="1.1"
      />
      <path
        d={`M${x - 3} ${cy - 1}L${x + 3} ${cy - 3}M${x - 3} ${cy + 3.5}L${x + 3} ${cy + 1.5}`}
        strokeWidth="2.2"
      />
    </g>
  );
}

function Rest({ chunk, x }: { chunk: ScoreChunk; x: number }) {
  const dot = chunk.dotted ? <circle cx={x + 9} cy={15} r="1.7" fill="currentColor" /> : null;
  switch (chunk.value) {
    case 'whole':
      return (
        <g>
          <rect x={x - 6} y={10} width="12" height="5" fill="currentColor" />
          {dot}
        </g>
      );
    case 'half':
      return (
        <g>
          <rect x={x - 6} y={15} width="12" height="5" fill="currentColor" />
          {dot}
        </g>
      );
    case 'quarter':
      return (
        <g>
          <path
            d={`M${x - 2} ${7} l5.5 8 -4.5 6 5 7 c-4 -2 -7 0 -4 6`}
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
          {dot}
        </g>
      );
    default:
      return (
        <g>
          <circle cx={x - 3} cy={15.5} r="2.4" fill="currentColor" />
          <path
            d={`M${x - 4} ${16.5}q4 2.5 8 -2.5L${x} ${31}`}
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
          {dot}
        </g>
      );
  }
}

/* ------------------------------------------------------------------ */
/* Khuông 1 tay trong 1 dòng                                            */
/* ------------------------------------------------------------------ */

interface HandLayout {
  chunks: ScoreChunk[];
  /** Hướng đuôi (true = xuống) cho mỗi chunk. */
  down: boolean[];
  beamY: Map<number, number>;
}

function prepareHand(chunks: ScoreChunk[]): HandLayout {
  const down = chunks.map((c) => {
    if (c.rest || c.notes.length === 0) return false;
    const ps = c.notes.map((n) => n.pos);
    return (Math.min(...ps) + Math.max(...ps)) / 2 >= 4;
  });
  const groups = new Map<number, number[]>();
  chunks.forEach((c, i) => {
    if (c.beam === undefined) return;
    const list = groups.get(c.beam) ?? [];
    list.push(i);
    groups.set(c.beam, list);
  });
  const beamY = new Map<number, number>();
  for (const [id, members] of groups) {
    const ps = members.flatMap((i) => chunks[i]!.notes.map((n) => n.pos));
    const groupDown = (Math.min(...ps) + Math.max(...ps)) / 2 >= 4;
    for (const i of members) down[i] = groupDown;
    beamY.set(
      id,
      groupDown
        ? Math.max(y(Math.min(...ps)) + STEM, MIDDLE)
        : Math.min(y(Math.max(...ps)) - STEM, MIDDLE),
    );
  }
  return { chunks, down, beamY };
}

interface StaffRender {
  nodes: ReactNode[];
  minY: number;
  maxY: number;
  fingers: { x: number; finger: number }[];
}

function tiePath(x1: number, x2: number, ty: number, dir: number) {
  const mx = (x1 + x2) / 2;
  const h = Math.min(9, 4 + (x2 - x1) * 0.05);
  return `M${x1} ${ty}Q${mx} ${ty + dir * h} ${x2} ${ty}Q${mx} ${ty + dir * (h - 2.2)} ${x1} ${ty}Z`;
}

function tieDir(chunk: ScoreChunk, pos: number, down: boolean) {
  if (chunk.notes.length > 1) {
    const ps = chunk.notes.map((n) => n.pos);
    if (pos === Math.max(...ps)) return -1;
    if (pos === Math.min(...ps)) return 1;
  }
  if (chunk.value === 'whole') return pos >= 4 ? -1 : 1;
  return down ? -1 : 1;
}

function renderStaff(layout: HandLayout, sys: SystemGeom, m: Meter): StaffRender {
  const nodes: ReactNode[] = [];
  const fingers: StaffRender['fingers'] = [];
  let minY = 0;
  let maxY = 40;
  const ext = (...ys: number[]) => {
    for (const v of ys) {
      minY = Math.min(minY, v);
      maxY = Math.max(maxY, v);
    }
  };
  const lastBar = sys.firstBar + sys.bars;
  const barX = (bar: number) => sys.header + (bar - sys.firstBar) * sys.barW;
  const xOf = (c: ScoreChunk) =>
    c.wholeBarRest
      ? barX(c.bar) + sys.barW / 2
      : barX(c.bar) + BAR_PAD_L + c.offset * sys.cellW + 6;
  const { chunks, down, beamY } = layout;
  const beamDrawn = new Set<number>();
  const tripletBeats = new Map<string, number[]>();

  chunks.forEach((c, i) => {
    if (c.bar < sys.firstBar || c.bar >= lastBar) return;
    const x = xOf(c);
    if (c.rest) {
      nodes.push(<Rest key={`r${i}`} chunk={c} x={x} />);
      return;
    }
    if (c.triplet) {
      const key = `${c.bar}:${Math.floor(c.offset / m.sub)}`;
      tripletBeats.set(key, [...(tripletBeats.get(key) ?? []), i]);
    }
    const isDown = down[i]!;
    const ps = c.notes.map((n) => n.pos).sort((a, b) => a - b);
    const low = ps[0]!;
    const high = ps[ps.length - 1]!;
    const hollow = c.value === 'half' || c.value === 'whole';
    const stemmed = c.value !== 'whole';
    // Nốt cách quãng 2 trong hợp âm: lệch sang phía bên kia đuôi.
    const shift = new Map<number, number>();
    const order = isDown && stemmed ? [...ps].reverse() : ps;
    for (let k = 1; k < order.length; k++) {
      const prev = order[k - 1]!;
      if (Math.abs(order[k]! - prev) === 1 && !shift.get(prev)) {
        shift.set(order[k]!, isDown && stemmed ? -11.5 : 11.5);
      }
    }
    const rightShift = [...shift.values()].some((v) => v > 0);
    const leftShift = [...shift.values()].some((v) => v < 0);

    // Dòng kẻ phụ.
    for (let p = -2; p >= low; p -= 2) {
      nodes.push(
        <line
          key={`l${i}:${p}`}
          x1={x - 10 + (leftShift ? -11 : 0)}
          x2={x + 10 + (rightShift ? 11 : 0)}
          y1={y(p)}
          y2={y(p)}
          stroke="currentColor"
          strokeWidth="1"
        />,
      );
    }
    for (let p = 10; p <= high; p += 2) {
      nodes.push(
        <line
          key={`h${i}:${p}`}
          x1={x - 10 + (leftShift ? -11 : 0)}
          x2={x + 10 + (rightShift ? 11 : 0)}
          y1={y(p)}
          y2={y(p)}
          stroke="currentColor"
          strokeWidth="1"
        />,
      );
    }

    // Đầu nốt + chấm dôi + dấu hóa.
    let accCol = 0;
    let prevAccPos: number | null = null;
    const sortedNotes = [...c.notes].sort((a, b) => b.pos - a.pos);
    for (const note of sortedNotes) {
      const nx = x + (shift.get(note.pos) ?? 0);
      const ny = y(note.pos);
      ext(ny - 5, ny + 5);
      nodes.push(
        c.value === 'whole' ? (
          <ellipse
            key={`n${i}:${note.pos}`}
            cx={nx}
            cy={ny}
            rx="6.6"
            ry="4.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          />
        ) : (
          <ellipse
            key={`n${i}:${note.pos}`}
            cx={nx}
            cy={ny}
            rx={hollow ? 5.6 : 6}
            ry={hollow ? 3.6 : 4.1}
            transform={`rotate(-20 ${nx} ${ny})`}
            fill={hollow ? 'none' : 'currentColor'}
            stroke="currentColor"
            strokeWidth={hollow ? 1.8 : 0.6}
          />
        ),
      );
      if (c.dotted) {
        const dy = note.pos % 2 === 0 ? ny - 5 : ny;
        nodes.push(
          <circle
            key={`d${i}:${note.pos}`}
            cx={x + 11 + (rightShift ? 11 : 0)}
            cy={dy}
            r="1.7"
            fill="currentColor"
          />,
        );
      }
      if (note.accidental !== null) {
        accCol = prevAccPos !== null && prevAccPos - note.pos < 6 ? accCol + 1 : 0;
        prevAccPos = note.pos;
        const ax = x - 14 - accCol * 9 + (leftShift ? -11 : 0);
        ext(ny - 13, ny + 10);
        nodes.push(<Accidental key={`a${i}:${note.pos}`} alter={note.accidental} x={ax} cy={ny} />);
      }
    }

    // Đuôi, cờ.
    if (stemmed) {
      const sx = x + (isDown ? -5.6 : 5.6);
      const fromY = y(isDown ? high : low);
      const beamed = c.beam !== undefined;
      const endY = beamed
        ? beamY.get(c.beam!)!
        : isDown
          ? Math.max(y(low) + STEM, MIDDLE)
          : Math.min(y(high) - STEM, MIDDLE);
      ext(endY);
      nodes.push(
        <line
          key={`s${i}`}
          x1={sx}
          x2={sx}
          y1={fromY}
          y2={endY}
          stroke="currentColor"
          strokeWidth="1.3"
        />,
      );
      if (c.value === 'eighth' && !beamed) {
        nodes.push(
          <path
            key={`f${i}`}
            d={
              isDown
                ? `M${sx} ${endY}C${sx + 1} ${endY - 7} ${sx + 10} ${endY - 10} ${sx + 8} ${endY - 20}C${sx + 9} ${endY - 12} ${sx + 3} ${endY - 9} ${sx} ${endY - 8}Z`
                : `M${sx} ${endY}C${sx + 1} ${endY + 7} ${sx + 10} ${endY + 10} ${sx + 8} ${endY + 20}C${sx + 9} ${endY + 12} ${sx + 3} ${endY + 9} ${sx} ${endY + 8}Z`
            }
            fill="currentColor"
          />,
        );
      }
      if (beamed && !beamDrawn.has(c.beam!)) {
        beamDrawn.add(c.beam!);
        const members = chunks.flatMap((other, j) => (other.beam === c.beam ? [j] : []));
        const lastChunk = chunks[members[members.length - 1]!]!;
        const x2 = xOf(lastChunk) + (isDown ? -5.6 : 5.6);
        const by = beamY.get(c.beam!)!;
        const top = isDown ? by - 5 : by;
        nodes.push(
          <rect
            key={`b${i}`}
            x={sx - 0.65}
            y={top}
            width={x2 - sx + 1.3}
            height="5"
            fill="currentColor"
          />,
        );
      }
    }

    // Dấu nối.
    if (c.tieToNext) {
      const next = chunks[i + 1];
      const sameSystem = next !== undefined && next.bar < lastBar;
      const x1 = x + (c.dotted ? 15 : 8) + (rightShift ? 11 : 0);
      const x2 = sameSystem ? xOf(next) - 8 : sys.header + sys.bars * sys.barW - 2;
      for (const note of c.notes) {
        const dir = tieDir(c, note.pos, isDown);
        const ty = y(note.pos) + dir * 5;
        ext(ty + dir * 8);
        nodes.push(
          <path key={`t${i}:${note.pos}`} d={tiePath(x1, x2, ty, dir)} fill="currentColor" />,
        );
      }
    }
    if (c.tieFromPrev) {
      const prev = chunks[i - 1];
      if (prev && prev.bar < sys.firstBar) {
        const x1 = sys.header + 2;
        for (const note of c.notes) {
          const dir = tieDir(prev, note.pos, down[i - 1]!);
          const ty = y(note.pos) + dir * 5;
          nodes.push(
            <path key={`u${i}:${note.pos}`} d={tiePath(x1, x - 8, ty, dir)} fill="currentColor" />,
          );
        }
      }
    }

    if (c.finger) fingers.push({ x, finger: c.finger });
  });

  // Số 3 của chùm ba (nhịp đơn chia 3).
  for (const [key, members] of tripletBeats) {
    const xs = members.map((i) => xOf(chunks[i]!));
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const first = chunks[members[0]!]!;
    const isDown = down[members[0]!]!;
    const by = first.beam !== undefined ? beamY.get(first.beam) : undefined;
    const ty =
      by !== undefined
        ? isDown
          ? by + 13
          : by - 5
        : Math.min(...members.flatMap((i) => chunks[i]!.notes.map((n) => y(n.pos)))) - STEM - 6;
    ext(ty - 10, ty + 2);
    nodes.push(
      <text
        key={`3${key}`}
        x={cx + (isDown ? -5.6 : 5.6)}
        y={ty}
        textAnchor="middle"
        fontSize="11"
        fontStyle="italic"
        fontFamily="serif"
        fill="currentColor"
      >
        3
      </text>,
    );
  }

  return { nodes, minY, maxY, fingers };
}

/* ------------------------------------------------------------------ */
/* Đầu dòng: khóa, hóa biểu, số chỉ nhịp                                  */
/* ------------------------------------------------------------------ */

function StaffHeader({
  hand,
  lesson,
  m,
  first,
  width,
}: {
  hand: ScoreHand;
  lesson: BookLesson;
  m: Meter;
  first: boolean;
  width: number;
}) {
  const ks = lesson.keySignature;
  const kind = ks >= 0 ? 'sharp' : 'flat';
  const offset = hand === 'right' ? 0 : -2;
  const keyX = STAFF_LEFT + 8 + CLEF_W;
  const [top, bottom] = lesson.timeSignature.split('/');
  const timeX = keyX + Math.abs(ks) * KEY_ACC_W + (m.compound ? 20 : 13);
  return (
    <g>
      {Array.from({ length: 5 }, (_, line) => (
        <line
          key={line}
          x1={STAFF_LEFT}
          x2={width}
          y1={line * 10}
          y2={line * 10}
          stroke="currentColor"
          strokeWidth="0.8"
        />
      ))}
      <text
        x={STAFF_LEFT + 6}
        y={hand === 'right' ? 44 : 35}
        fontFamily="Segoe UI Symbol, Noto Music, Bravura Text, serif"
        fontSize={hand === 'right' ? 49 : 40}
        fill="currentColor"
      >
        {hand === 'right' ? '𝄞' : '𝄢'}
      </text>
      {Array.from({ length: Math.abs(ks) }, (_, i) => (
        <Accidental
          key={i}
          alter={ks >= 0 ? 1 : -1}
          x={keyX + 4 + i * KEY_ACC_W}
          cy={y(KEY_SIG_POSITIONS[kind][i]! + offset)}
        />
      ))}
      {first && (
        <text
          fontSize="21"
          fontWeight="bold"
          fontFamily="Georgia, serif"
          fill="currentColor"
          textAnchor="middle"
        >
          <tspan x={timeX} y="18">
            {top}
          </tspan>
          <tspan x={timeX} y="38">
            {bottom}
          </tspan>
        </text>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Dòng nhạc (2 khuông) + toàn bài                                      */
/* ------------------------------------------------------------------ */

function ScoreSystem({
  lesson,
  m,
  sys,
  hands,
  fullW,
  totalBars,
}: {
  lesson: BookLesson;
  m: Meter;
  sys: SystemGeom;
  hands: Record<ScoreHand, HandLayout>;
  fullW: number;
  totalBars: number;
}) {
  const rh = renderStaff(hands.right, sys, m);
  const lh = renderStaff(hands.left, sys, m);
  const rhRow = Math.min(rh.minY - 7, -9);
  const lhTop = Math.max(84, rh.maxY + 16 - Math.min(lh.minY, 0));
  const lhRow = Math.max(lh.maxY + 15, 56);
  const top = rhRow - 13;
  const bottom = lhTop + lhRow + 5;
  const isLast = sys.firstBar + sys.bars >= totalBars;
  const endX = sys.width;
  const barLines = Array.from({ length: sys.bars }, (_, b) => sys.header + (b + 1) * sys.barW);
  const from = sys.firstBar + 1;
  const to = sys.firstBar + sys.bars;
  return (
    <svg
      viewBox={`0 ${top} ${sys.width + 1} ${bottom - top}`}
      style={{ width: `${((sys.width + 1) / (fullW + 1)) * 100}%` }}
      className="block h-auto break-inside-avoid"
      role="img"
      aria-label={t(strings.lessons.scoreAria, { from, to })}
    >
      <g>
        <StaffHeader hand="right" lesson={lesson} m={m} first={sys.index === 0} width={endX} />
        {rh.nodes}
        {rh.fingers.map((f, i) => (
          <text key={i} x={f.x} y={rhRow} textAnchor="middle" fontSize="11" fill="currentColor">
            {f.finger}
          </text>
        ))}
      </g>
      <g transform={`translate(0 ${lhTop})`}>
        <StaffHeader hand="left" lesson={lesson} m={m} first={sys.index === 0} width={endX} />
        {lh.nodes}
        {lh.fingers.map((f, i) => (
          <text key={i} x={f.x} y={lhRow} textAnchor="middle" fontSize="11" fill="currentColor">
            {f.finger}
          </text>
        ))}
      </g>
      <line
        x1={STAFF_LEFT}
        x2={STAFF_LEFT}
        y1="0"
        y2={lhTop + 40}
        stroke="currentColor"
        strokeWidth="1.2"
      />
      {barLines.map((bx, b) =>
        isLast && b === sys.bars - 1 ? (
          <g key={b}>
            <line x1={bx - 6} x2={bx - 6} y1="0" y2={lhTop + 40} stroke="currentColor" />
            <rect x={bx - 3.5} y="0" width="3.5" height={lhTop + 40} fill="currentColor" />
          </g>
        ) : (
          <line key={b} x1={bx} x2={bx} y1="0" y2={lhTop + 40} stroke="currentColor" />
        ),
      )}
      {Array.from({ length: sys.bars }, (_, b) => (
        <text
          key={`n${b}`}
          x={sys.header + b * sys.barW + (b === 0 ? -sys.header + STAFF_LEFT : 2)}
          y={rhRow}
          fontSize="10"
          fontStyle="italic"
          fill="currentColor"
          opacity="0.7"
        >
          {sys.firstBar + b + 1}
        </text>
      ))}
    </svg>
  );
}

/** Theo dõi bề rộng khung để chọn số ô nhịp mỗi dòng (không re-render theo MIDI). */
function useWideScore() {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setWide(el.clientWidth >= WIDE_MIN_PX || el.clientWidth === 0);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, wide };
}

export const LessonScore = memo(function LessonScore({ lesson }: { lesson: BookLesson }) {
  const { ref, wide } = useWideScore();
  const m = useMemo(() => lessonMeter(lesson), [lesson]);
  const hands = useMemo(
    () => ({
      right: prepareHand(layoutHand(lesson, 'right')),
      left: prepareHand(layoutHand(lesson, 'left')),
    }),
    [lesson],
  );
  const { systems, fullW, totalBars } = useMemo(
    () => systemsFor(lesson, m, wide),
    [lesson, m, wide],
  );
  return (
    <div ref={ref} className="space-y-4 rounded-lg bg-white p-2 text-slate-950 sm:p-4 print:p-0">
      {systems.map((sys) => (
        <ScoreSystem
          key={`${wide ? 'w' : 'n'}${sys.index}`}
          lesson={lesson}
          m={m}
          sys={sys}
          hands={hands}
          fullW={fullW}
          totalBars={totalBars}
        />
      ))}
    </div>
  );
});
