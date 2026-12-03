import { lessonNotes, type BookLesson } from '@/content/lessonBook';

const DIATONIC: Readonly<Record<number, number>> = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };
const pitchStep = (midi: number) => Math.floor(midi / 12) * 7 + (DIATONIC[midi % 12] ?? 0);
const tops = { right: 43, left: 125 };
const bottomPitches = { right: 64, left: 43 };
type Hand = keyof typeof tops;

function staffBeat(
  beat: BookLesson['right'][number],
  hand: Hand,
  x: number,
  finger: number | undefined,
) {
  const top = tops[hand];
  const y = (step: number) => top + 40 - 5 * step;
  if (beat === null) {
    return (
      <path
        d={`M${x - 2} ${top + 6} l6 10 -5 7 5 7 -6 -3 2 8`}
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
      />
    );
  }
  const positions = lessonNotes(beat).map(
    (note) => pitchStep(note) - pitchStep(bottomPitches[hand]),
  );
  const low = Math.min(...positions);
  const high = Math.max(...positions);
  const down = (low + high) / 2 >= 4;
  const ledger = [];
  for (let step = -2; step >= low; step -= 2) ledger.push(step);
  for (let step = 10; step <= high; step += 2) ledger.push(step);
  const stemX = x + (down ? -5 : 5);
  return (
    <g>
      {ledger.map((step) => (
        <line key={step} x1={x - 10} x2={x + 10} y1={y(step)} y2={y(step)} stroke="currentColor" />
      ))}
      {positions.map((step) => (
        <ellipse
          key={step}
          cx={x}
          cy={y(step)}
          rx="6"
          ry="3.9"
          transform={`rotate(-17 ${x} ${y(step)})`}
          fill="currentColor"
        />
      ))}
      <line
        x1={stemX}
        x2={stemX}
        y1={y(down ? high : low)}
        y2={y(down ? low : high) + (down ? 28 : -28)}
        stroke="currentColor"
        strokeWidth="1.35"
      />
      {!!finger && (
        <text
          x={x}
          y={hand === 'right' ? 14 : 192}
          textAnchor="middle"
          fill="currentColor"
          fontSize="12"
        >
          {finger}
        </text>
      )}
    </g>
  );
}

export function LessonScore({ lesson }: { lesson: BookLesson }) {
  return (
    <div className="space-y-3 rounded-lg bg-white p-2 text-slate-950 sm:p-4">
      {Array.from({ length: Math.ceil(lesson.right.length / 8) }, (_, system) => (
        <svg
          key={system}
          viewBox="0 0 510 204"
          className="block h-auto w-full break-inside-avoid"
          role="img"
          aria-label={`Bản nhạc hai tay, ô ${system * 2 + 1} đến ${system * 2 + 2}`}
        >
          {(['right', 'left'] as const).map((hand) => (
            <g key={hand}>
              {Array.from({ length: 5 }, (_, line) => (
                <line
                  key={line}
                  x1="25"
                  x2="498"
                  y1={tops[hand] + line * 10}
                  y2={tops[hand] + line * 10}
                  stroke="currentColor"
                  strokeWidth="0.8"
                />
              ))}
              <text
                x="33"
                y={tops[hand] + (hand === 'right' ? 44 : 35)}
                fontFamily="Segoe UI Symbol, Noto Music, serif"
                fontSize={hand === 'right' ? 49 : 40}
                fill="currentColor"
              >
                {hand === 'right' ? '𝄞' : '𝄢'}
              </text>
              {system === 0 && (
                <text
                  x="77"
                  y={tops[hand] + 17}
                  fontSize="18"
                  fontWeight="bold"
                  fontFamily="serif"
                  fill="currentColor"
                >
                  <tspan x="77">4</tspan>
                  <tspan x="77" dy="20">
                    4
                  </tspan>
                </text>
              )}
              {lesson[hand].slice(system * 8, system * 8 + 8).map((beat, i) => (
                <g key={i}>
                  {staffBeat(beat, hand, 110 + i * 49, lesson.fingers?.[hand][system * 8 + i])}
                </g>
              ))}
            </g>
          ))}
          {[25, 281, 498].map((x) => (
            <line key={x} x1={x} x2={x} y1="43" y2="165" stroke="currentColor" />
          ))}
          {system * 8 + 8 >= lesson.right.length && (
            <line x1="493" x2="493" y1="43" y2="165" stroke="currentColor" />
          )}
          <text x="9" y="35" fontSize="12" fill="currentColor">
            {system * 2 + 1}
          </text>
          <text x="285" y="35" fontSize="12" fill="currentColor">
            {system * 2 + 2}
          </text>
        </svg>
      ))}
    </div>
  );
}
