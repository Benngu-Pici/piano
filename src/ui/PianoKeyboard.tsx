import { memo, useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { strings } from '@/content';
import { cn } from './cn';
import {
  BLACK_KEY_HEIGHT,
  MIDDLE_C_MIDI,
  WHITE_KEY_HEIGHT,
  buildPianoLayout,
  formatMidiNoteName,
  formatMidiPitchClass,
  formatScaleDegree,
  type PianoRange,
} from './pianoUtils';

export type MidiNoteCollection = ReadonlySet<number> | readonly number[];
export type PianoKeyState = 'idle' | 'active' | 'correct' | 'wrong' | 'hint';

export interface PianoKeyboardProps {
  range: PianoRange;
  activeNotes?: MidiNoteCollection;
  correctNotes?: MidiNoteCollection;
  wrongNotes?: MidiNoteCollection;
  hintNotes?: MidiNoteCollection;
  showNoteNames?: boolean;
  showDegrees?: boolean;
  keyTonic?: number | string;
  onKeyDown?: (midi: number) => void;
  onKeyUp?: (midi: number) => void;
  ariaLabel?: string;
  className?: string;
}

const STATE_LABELS_VI: Record<Exclude<PianoKeyState, 'idle'>, string> = {
  active: strings.status.active,
  correct: strings.status.correct,
  wrong: strings.feedback.wrong,
  hint: strings.status.hint,
};

const STATE_GLYPHS: Record<Exclude<PianoKeyState, 'idle'>, string> = {
  active: '●',
  correct: '✓',
  wrong: '✗',
  hint: '?',
};

function toLookupSet(notes?: MidiNoteCollection): ReadonlySet<number> {
  if (!notes) return EMPTY_SET;
  if (notes instanceof Set) return notes;
  return new Set(notes);
}

const EMPTY_SET: ReadonlySet<number> = new Set<number>();

interface PianoKeyProps {
  midi: number;
  isBlack: boolean;
  x: number;
  width: number;
  height: number;
  state: PianoKeyState;
  isMiddleC: boolean;
  noteLabel: string;
  degreeLabel: string;
  accessibleNoteName: string;
  interactive: boolean;
  onKeyDown?: (midi: number) => void;
  onKeyUp?: (midi: number) => void;
}

function getKeyFill(isBlack: boolean, state: PianoKeyState): string {
  switch (state) {
    case 'correct':
      return 'var(--pe-correct)';
    case 'wrong':
      return 'var(--pe-wrong)';
    case 'hint':
      return 'var(--pe-hint)';
    case 'active':
      return 'var(--pe-active)';
    default:
      return isBlack ? 'var(--pe-key-black)' : 'var(--pe-key-white)';
  }
}

function getKeyStroke(isBlack: boolean, state: PianoKeyState): string {
  if (state !== 'idle') {
    return isBlack ? 'var(--pe-bg)' : 'var(--pe-key-white-border)';
  }
  return isBlack ? 'var(--pe-key-black-border)' : 'var(--pe-key-white-border)';
}

function getKeyTextFill(isBlack: boolean, state: PianoKeyState): string {
  switch (state) {
    case 'correct':
      return 'var(--pe-correct-fg)';
    case 'wrong':
      return 'var(--pe-wrong-fg)';
    case 'hint':
      return 'var(--pe-hint-fg)';
    case 'active':
      return 'var(--pe-active-fg)';
    default:
      return isBlack ? 'var(--pe-key-black-label)' : 'var(--pe-key-white-label)';
  }
}

const PianoKey = memo(function PianoKey({
  midi,
  isBlack,
  x,
  width,
  height,
  state,
  isMiddleC,
  noteLabel,
  degreeLabel,
  accessibleNoteName,
  interactive,
  onKeyDown,
  onKeyUp,
}: PianoKeyProps) {
  const pressedByPointerRef = useRef(false);

  const statusText = state === 'idle' ? '' : STATE_LABELS_VI[state];
  const ariaLabelParts = [accessibleNoteName];
  if (isMiddleC) ariaLabelParts.push(`(${strings.piano.middleC})`);
  if (statusText) ariaLabelParts.push(`— ${statusText}`);
  const accessibleLabel = ariaLabelParts.join(' ');

  const fill = getKeyFill(isBlack, state);
  const stroke = getKeyStroke(isBlack, state);
  const textFill = getKeyTextFill(isBlack, state);
  const centerX = x + width / 2;

  const handlePointerDown = (event: PointerEvent<SVGGElement>) => {
    if (!interactive || !onKeyDown) return;
    event.preventDefault();
    if (!pressedByPointerRef.current) {
      pressedByPointerRef.current = true;
      onKeyDown(midi);
    }
  };

  const releasePointer = () => {
    if (pressedByPointerRef.current) {
      pressedByPointerRef.current = false;
      onKeyUp?.(midi);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (!interactive || !onKeyDown || event.repeat) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onKeyDown(midi);
    }
  };

  const handleKeyUp = (event: KeyboardEvent<SVGGElement>) => {
    if (!interactive || !onKeyUp) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onKeyUp(midi);
    }
  };

  const statusGlyph = state === 'idle' ? null : STATE_GLYPHS[state];
  const hasBothLabels = Boolean(noteLabel && degreeLabel);

  return (
    <g
      data-midi={midi}
      data-key-type={isBlack ? 'black' : 'white'}
      data-state={state}
      data-middle-c={isMiddleC ? 'true' : undefined}
      role={interactive ? 'button' : 'img'}
      tabIndex={interactive ? -1 : undefined}
      aria-label={accessibleLabel}
      aria-pressed={interactive ? state === 'active' : undefined}
      className={cn(
        'outline-none transition-[filter] duration-instant',
        interactive && 'cursor-pointer hover:brightness-95 focus-visible:outline-2',
      )}
      onPointerDown={handlePointerDown}
      onPointerUp={releasePointer}
      onPointerLeave={releasePointer}
      onPointerCancel={releasePointer}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
    >
      <rect
        x={x + 0.5}
        y={0.5}
        width={width - 1}
        height={height - 1}
        rx={isBlack ? 3 : 4}
        ry={isBlack ? 3 : 4}
        fill={fill}
        stroke={stroke}
        strokeWidth={isBlack ? 1 : 1}
        style={{ transition: 'fill 80ms ease' }}
      />

      {/* Bóng đổ / vát đáy tinh tế cho phím nổi bật */}
      {isBlack ? (
        <rect
          x={x + 2.5}
          y={2}
          width={Math.max(width - 5, 2)}
          height={Math.max(height - 12, 8)}
          rx={2}
          fill={state === 'idle' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)'}
          pointerEvents="none"
        />
      ) : (
        <rect
          x={x + 1.5}
          y={height - 7}
          width={width - 3}
          height={5}
          rx={2}
          fill={state === 'idle' ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.14)'}
          pointerEvents="none"
        />
      )}

      {/* Ký hiệu trạng thái (không chỉ dựa vào màu — WCAG AA) */}
      {statusGlyph && (
        <text
          x={centerX}
          y={isBlack ? BLACK_KEY_HEIGHT - 30 : WHITE_KEY_HEIGHT - 44}
          textAnchor="middle"
          fill={textFill}
          fontSize={isBlack ? 11 : 13}
          fontWeight={700}
          fontFamily="var(--font-sans)"
          pointerEvents="none"
          aria-hidden="true"
        >
          {statusGlyph}
        </text>
      )}

      {/* Đánh dấu C giữa (C4 — MIDI 60) */}
      {isMiddleC && (
        <g pointerEvents="none" aria-hidden="true">
          <circle
            cx={centerX}
            cy={noteLabel || degreeLabel ? WHITE_KEY_HEIGHT - 30 : WHITE_KEY_HEIGHT - 22}
            r={3.5}
            fill={state === 'idle' ? 'var(--pe-key-middle-c)' : textFill}
          />
          {!noteLabel && !degreeLabel && (
            <text
              x={centerX}
              y={WHITE_KEY_HEIGHT - 9}
              textAnchor="middle"
              fill={state === 'idle' ? 'var(--pe-key-middle-c)' : textFill}
              fontSize={9}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              C4
            </text>
          )}
        </g>
      )}

      {/* Nhãn bậc và/hoặc tên nốt */}
      {degreeLabel && (
        <text
          x={centerX}
          y={
            isBlack
              ? hasBothLabels
                ? BLACK_KEY_HEIGHT - 18
                : BLACK_KEY_HEIGHT - 10
              : hasBothLabels
                ? WHITE_KEY_HEIGHT - 22
                : WHITE_KEY_HEIGHT - 12
          }
          textAnchor="middle"
          fill={textFill}
          fontSize={isBlack ? 8.5 : 10.5}
          fontWeight={700}
          fontFamily="var(--font-mono)"
          pointerEvents="none"
          aria-hidden="true"
        >
          {degreeLabel}
        </text>
      )}

      {noteLabel && (
        <text
          x={centerX}
          y={isBlack ? BLACK_KEY_HEIGHT - 8 : WHITE_KEY_HEIGHT - 10}
          textAnchor="middle"
          fill={textFill}
          fontSize={isBlack ? 7.5 : 9.5}
          fontWeight={isMiddleC ? 700 : 600}
          fontFamily="var(--font-mono)"
          pointerEvents="none"
          aria-hidden="true"
        >
          {noteLabel}
        </text>
      )}
    </g>
  );
});

export function PianoKeyboard({
  range,
  activeNotes,
  correctNotes,
  wrongNotes,
  hintNotes,
  showNoteNames = false,
  showDegrees = false,
  keyTonic,
  onKeyDown,
  onKeyUp,
  ariaLabel = strings.piano.ariaLabel,
  className,
}: PianoKeyboardProps) {
  const layout = useMemo(
    () => buildPianoLayout(range.low, range.high),
    [range.low, range.high],
  );

  const activeSet = useMemo(() => toLookupSet(activeNotes), [activeNotes]);
  const correctSet = useMemo(() => toLookupSet(correctNotes), [correctNotes]);
  const wrongSet = useMemo(() => toLookupSet(wrongNotes), [wrongNotes]);
  const hintSet = useMemo(() => toLookupSet(hintNotes), [hintNotes]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const interactive = Boolean(onKeyDown || onKeyUp);
  const minScrollWidth = Math.max(layout.whiteKeys.length * 18, 560);

  // Khi bàn phím cuộn ngang trên màn hình nhỏ, tự căn giữa quanh C giữa (C4) để dễ nhìn
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || container.scrollWidth <= container.clientWidth) return;
    const middleCKey = layout.whiteKeys.find((k) => k.midi === MIDDLE_C_MIDI);
    if (!middleCKey || layout.totalWidth === 0) return;
    const ratio = (middleCKey.x + middleCKey.width / 2) / layout.totalWidth;
    const targetLeft = Math.max(0, ratio * container.scrollWidth - container.clientWidth / 2);
    container.scrollLeft = targetLeft;
  }, [layout]);

  const resolveKeyState = (midi: number): PianoKeyState => {
    if (wrongSet.has(midi)) return 'wrong';
    if (correctSet.has(midi)) return 'correct';
    if (activeSet.has(midi)) return 'active';
    if (hintSet.has(midi)) return 'hint';
    return 'idle';
  };

  const renderKey = (keyGeom: (typeof layout.whiteKeys)[number]) => {
    const { midi, isBlack, x, width, height } = keyGeom;
    const isMiddleC = midi === MIDDLE_C_MIDI;
    const state = resolveKeyState(midi);
    const accessibleNoteName = formatMidiNoteName(midi, keyTonic);
    const noteLabel = showNoteNames
      ? midi % 12 === 0
        ? formatMidiNoteName(midi, keyTonic)
        : formatMidiPitchClass(midi, keyTonic)
      : '';
    const degreeLabel = showDegrees ? formatScaleDegree(midi, keyTonic) : '';

    return (
      <PianoKey
        key={midi}
        midi={midi}
        isBlack={isBlack}
        x={x}
        width={width}
        height={height}
        state={state}
        isMiddleC={isMiddleC}
        noteLabel={noteLabel}
        degreeLabel={degreeLabel}
        accessibleNoteName={accessibleNoteName}
        interactive={interactive}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      />
    );
  };

  return (
    <div
      ref={scrollRef}
      className={cn(
        'w-full overflow-x-auto rounded-lg border border-border bg-surface p-2 sm:p-3 shadow-sm',
        className,
      )}
    >
      <div
        className="w-full rounded-md overflow-hidden"
        style={{
          minWidth: `${minScrollWidth}px`,
          backgroundColor: 'var(--pe-key-bed)',
          padding: '4px 3px 3px 3px',
        }}
      >
        <svg
          role="group"
          aria-label={ariaLabel}
          viewBox={`0 0 ${layout.totalWidth} ${WHITE_KEY_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          className="block w-full h-auto select-none touch-pan-x"
        >
          <g data-layer="white-keys">{layout.whiteKeys.map(renderKey)}</g>
          <g data-layer="black-keys">{layout.blackKeys.map(renderKey)}</g>
        </svg>
      </div>
    </div>
  );
}
