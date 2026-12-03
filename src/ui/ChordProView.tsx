import { memo } from 'react';
import { cn } from './cn';

export type Segment = {
  chord: string | null;
  text: string;
};

export type SongLine =
  | { kind: 'lyric'; segments: Segment[] }
  | { kind: 'directive'; name: string; value: string }
  | { kind: 'section'; label: string; section?: 'chorus' | 'verse' | 'bridge' | 'comment' }
  | { kind: 'empty' };

export type ChordProMode = 'name' | 'degree';
export type ChordProFontScale = 1 | 1.25 | 1.5 | 2;

export interface ChordProViewProps {
  lines: readonly SongLine[];
  /** Hàm đổi tên hợp âm thành nhãn hiển thị (tên ♭/♯ hoặc bậc "6m", "V"); page truyền vào. */
  renderChord: (symbol: string) => string;
  mode?: ChordProMode;
  fontScale?: ChordProFontScale;
  highlightLine?: number;
  showChords?: boolean;
  className?: string;
}

/** Cỡ chữ gốc 18px (1.125rem) tối ưu đọc từ xa 60–80 cm theo DESIGN_SYSTEM. */
const BASE_FONT_SIZE_REM = 1.125;

const COMMENT_DIRECTIVES = new Set(['comment', 'c']);

function isCommentDirective(name: string): boolean {
  return COMMENT_DIRECTIVES.has(name.trim().toLowerCase());
}

function ChordProViewInner({
  lines,
  renderChord,
  mode = 'name',
  fontScale = 1,
  highlightLine,
  showChords = true,
  className,
}: ChordProViewProps) {
  const fontSizeRem = BASE_FONT_SIZE_REM * fontScale;

  return (
    <article
      data-component="chordpro-view"
      data-mode={mode}
      data-font-scale={String(fontScale)}
      data-show-chords={showChords ? 'true' : 'false'}
      style={{ fontSize: `${fontSizeRem}rem` }}
      className={cn('flex w-full flex-col gap-[0.35em] font-sans text-fg antialiased', className)}
    >
      {lines.map((line, lineIndex) => {
        if (line.kind === 'directive') {
          if (isCommentDirective(line.name) && line.value.trim().length > 0) {
            return (
              <p
                key={lineIndex}
                data-line-index={lineIndex}
                data-line-kind="comment"
                className="my-[0.25em] border-l-2 border-border-strong pl-3 text-[0.78em] italic leading-[1.45] text-fg-muted"
              >
                {line.value}
              </p>
            );
          }
          // Các directive metadata (title, key, tempo, time, ...) do trang hiển thị ở phần đầu.
          return null;
        }

        if (line.kind === 'section') {
          if (line.section === 'comment') {
            if (line.label.trim().length === 0) return null;
            return (
              <p
                key={lineIndex}
                data-line-index={lineIndex}
                data-line-kind="comment"
                className="my-[0.25em] border-l-2 border-border-strong pl-3 text-[0.78em] italic leading-[1.45] text-fg-muted"
              >
                {line.label}
              </p>
            );
          }
          return (
            <div
              key={lineIndex}
              data-line-index={lineIndex}
              data-line-kind="section"
              className="mt-[0.85em] mb-[0.15em] flex items-center gap-3 first:mt-0"
            >
              <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-[0.65em] py-[0.18em] text-[0.68em] font-semibold uppercase tracking-wider text-fg-muted">
                {line.label}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-border/80" />
            </div>
          );
        }

        if (line.kind === 'empty') {
          return (
            <div
              key={lineIndex}
              aria-hidden="true"
              data-line-index={lineIndex}
              data-line-kind="empty"
              className="h-[0.75em] shrink-0"
            />
          );
        }

        // kind === 'lyric'
        const hasAnyLyricText = line.segments.some((seg) => seg.text.length > 0);
        if (!showChords && !hasAnyLyricText) {
          return null;
        }

        const lineHasChords =
          showChords &&
          line.segments.some((seg) => seg.chord !== null && seg.chord.trim().length > 0);
        const isHighlighted = highlightLine === lineIndex;

        return (
          <div
            key={lineIndex}
            data-line-index={lineIndex}
            data-line-kind="lyric"
            data-highlighted={isHighlighted ? 'true' : undefined}
            aria-current={isHighlighted ? 'true' : undefined}
            className={cn(
              'flex flex-wrap items-end gap-y-[0.45em] rounded-r-md border-l-[3px] py-[0.18em] pl-3 pr-2',
              'transition-colors duration-fast',
              isHighlighted ? 'border-l-active bg-active-soft/70' : 'border-l-transparent',
            )}
          >
            {line.segments.map((seg, segIndex) => {
              const hasChord = showChords && seg.chord !== null && seg.chord.trim().length > 0;
              const chordLabel = hasChord && seg.chord !== null ? renderChord(seg.chord) : null;
              const showChordLabel = Boolean(chordLabel && chordLabel.length > 0);
              const isEmptyText = seg.text.length === 0;

              if (!showChords && isEmptyText) {
                return null;
              }

              return (
                <span
                  key={segIndex}
                  data-segment=""
                  data-has-chord={showChordLabel ? 'true' : 'false'}
                  data-empty-text={isEmptyText ? 'true' : undefined}
                  className="inline-flex max-w-full flex-col justify-end align-bottom"
                >
                  {showChords && lineHasChords && (
                    <span
                      data-chord={showChordLabel ? (chordLabel ?? '') : undefined}
                      aria-hidden={showChordLabel ? undefined : 'true'}
                      className={cn(
                        'mb-[0.12em] block whitespace-nowrap leading-[1.2] select-none',
                        showChordLabel && (isEmptyText ? 'pr-[0.65em]' : 'pr-[0.5em]'),
                        showChordLabel &&
                          (mode === 'degree'
                            ? 'font-mono text-[0.86em] font-bold tracking-tight text-hint-text'
                            : 'font-display text-[0.92em] font-bold tracking-tight text-primary-text'),
                      )}
                    >
                      {showChordLabel ? (
                        mode === 'degree' ? (
                          <span className="inline-block rounded-[0.25em] bg-hint-soft px-[0.28em] py-[0.02em] tabular-nums">
                            {chordLabel}
                          </span>
                        ) : (
                          chordLabel
                        )
                      ) : (
                        '\u00A0'
                      )}
                    </span>
                  )}

                  <span
                    data-lyric=""
                    aria-hidden={isEmptyText ? 'true' : undefined}
                    className="block whitespace-break-spaces break-words leading-[1.45] text-fg"
                  >
                    {isEmptyText ? '\u00A0' : seg.text}
                  </span>
                </span>
              );
            })}
          </div>
        );
      })}
    </article>
  );
}

export const ChordProView = memo(ChordProViewInner);
ChordProView.displayName = 'ChordProView';
