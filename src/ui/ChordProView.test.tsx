import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChordProView, type SongLine } from './ChordProView';

afterEach(() => {
  cleanup();
});

const SAMPLE_LINES: SongLine[] = [
  { kind: 'directive', name: 'title', value: 'Chiều phố nhỏ (lời mẫu)' },
  { kind: 'directive', name: 'key', value: 'C' },
  { kind: 'directive', name: 'tempo', value: '72' },
  { kind: 'directive', name: 'comment', value: 'Phiên khúc 1–5–6–4' },
  { kind: 'section', label: 'Phiên khúc' },
  {
    kind: 'lyric',
    segments: [
      { chord: 'C', text: 'Chiều nay phố nhỏ ' },
      { chord: 'G', text: 'mưa giăng thật khẽ' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: null, text: 'Một câu ca ' },
      { chord: 'Am', text: 'ấm áp ' },
      { chord: 'F', text: '' },
    ],
  },
  { kind: 'empty' },
  { kind: 'section', label: 'Điệp khúc' },
  {
    kind: 'lyric',
    segments: [
      { chord: 'F', text: 'Ru ta ' },
      { chord: 'Fm', text: 'yên giấc ' },
      { chord: 'C', text: 'thôi' },
    ],
  },
];

describe('ChordProView', () => {
  it('renders each chord and its lyric text inside the same segment', () => {
    const renderChord = vi.fn((symbol: string) => symbol.replace(/b/g, '♭').replace(/#/g, '♯'));
    const { container } = render(<ChordProView lines={SAMPLE_LINES} renderChord={renderChord} />);

    const lyricLines = container.querySelectorAll('[data-line-kind="lyric"]');
    expect(lyricLines).toHaveLength(3);

    const firstLineSegments = lyricLines[0]!.querySelectorAll('[data-segment]');
    expect(firstLineSegments).toHaveLength(2);

    // Segment 0: [C]Chiều nay phố nhỏ
    expect(firstLineSegments[0]!.querySelector('[data-chord]')?.textContent).toBe('C');
    expect(firstLineSegments[0]!.querySelector('[data-lyric]')?.textContent).toBe(
      'Chiều nay phố nhỏ ',
    );

    // Segment 1: [G]mưa giăng thật khẽ
    expect(firstLineSegments[1]!.querySelector('[data-chord]')?.textContent).toBe('G');
    expect(firstLineSegments[1]!.querySelector('[data-lyric]')?.textContent).toBe(
      'mưa giăng thật khẽ',
    );
    expect(renderChord).toHaveBeenCalledWith('C');
    expect(renderChord).toHaveBeenCalledWith('G');
  });

  it('keeps space for chords on empty-text segments', () => {
    const lines: SongLine[] = [
      {
        kind: 'lyric',
        segments: [
          { chord: 'Am', text: 'Để lại câu hát ' },
          { chord: 'G', text: '' },
        ],
      },
      {
        kind: 'lyric',
        segments: [
          { chord: 'C', text: '' },
          { chord: 'G/B', text: '' },
        ],
      },
    ];

    const { container } = render(<ChordProView lines={lines} renderChord={(s) => s} />);

    const emptySegments = container.querySelectorAll('[data-empty-text="true"]');
    expect(emptySegments).toHaveLength(3);

    expect(emptySegments[0]!.querySelector('[data-chord]')?.textContent).toBe('G');
    expect(emptySegments[0]!.querySelector('[data-lyric]')?.textContent).toBe('\u00A0');

    expect(emptySegments[1]!.querySelector('[data-chord]')?.textContent).toBe('C');
    expect(emptySegments[2]!.querySelector('[data-chord]')?.textContent).toBe('G/B');
  });

  it('hides all chords when showChords is false while preserving lyrics', () => {
    const renderChord = vi.fn((s: string) => s);
    const { container } = render(
      <ChordProView lines={SAMPLE_LINES} renderChord={renderChord} showChords={false} />,
    );

    expect(renderChord).not.toHaveBeenCalled();
    expect(container.querySelectorAll('[data-chord]')).toHaveLength(0);
    expect(screen.queryByText('Am')).toBeNull();
    expect(screen.queryByText('Fm')).toBeNull();

    // Lời tiếng Việt vẫn hiển thị đầy đủ
    expect(screen.getByText(/Chiều nay phố nhỏ/)).not.toBeNull();
    expect(screen.getByText(/mưa giăng thật khẽ/)).not.toBeNull();
    expect(screen.getByText(/yên giấc/)).not.toBeNull();
  });

  it('hides metadata directives (title/key/tempo) and displays section labels', () => {
    render(<ChordProView lines={SAMPLE_LINES} renderChord={(s) => s} />);

    expect(screen.queryByText('Chiều phố nhỏ (lời mẫu)')).toBeNull();
    expect(screen.queryByText('72')).toBeNull();

    expect(screen.getByText('Phiên khúc')).not.toBeNull();
    expect(screen.getByText('Điệp khúc')).not.toBeNull();
    expect(screen.getByText('Phiên khúc 1–5–6–4')).not.toBeNull();
  });

  it('renders section lines with section "comment" as italic comments, not section labels', () => {
    const lines: SongLine[] = [
      { kind: 'section', label: 'Điệp khúc', section: 'chorus' },
      { kind: 'section', label: 'Hát chậm, nhẹ nhàng', section: 'comment' },
    ];
    const { container } = render(<ChordProView lines={lines} renderChord={(s) => s} />);

    const comment = container.querySelector('[data-line-index="1"]');
    expect(comment?.getAttribute('data-line-kind')).toBe('comment');
    expect(comment?.textContent).toBe('Hát chậm, nhẹ nhàng');
    expect(comment?.className).toContain('italic');
    expect(comment?.className).not.toContain('uppercase');

    const section = container.querySelector('[data-line-index="0"]');
    expect(section?.getAttribute('data-line-kind')).toBe('section');
    expect(container.querySelectorAll('[data-line-kind="section"]')).toHaveLength(1);
  });

  it('applies distinct mono styling in degree mode and scales font with fontScale', () => {
    const degreeMap: Record<string, string> = {
      C: '1',
      G: '5',
      Am: '6m',
      F: '4',
      Fm: '4m',
    };
    const { container } = render(
      <ChordProView
        lines={SAMPLE_LINES}
        renderChord={(s) => degreeMap[s] ?? s}
        mode="degree"
        fontScale={1.5}
        highlightLine={5}
      />,
    );

    const root = container.querySelector('[data-component="chordpro-view"]') as HTMLElement;
    expect(root.getAttribute('data-mode')).toBe('degree');
    expect(root.getAttribute('data-font-scale')).toBe('1.5');
    expect(root.style.fontSize).toBe(`${1.125 * 1.5}rem`);

    const chordEl = container.querySelector('[data-chord="6m"]');
    expect(chordEl).not.toBeNull();
    expect(chordEl?.className).toContain('font-mono');
    expect(chordEl?.className).toContain('text-hint-text');

    const highlighted = container.querySelector('[data-line-index="5"]');
    expect(highlighted?.getAttribute('data-highlighted')).toBe('true');
    expect(highlighted?.getAttribute('aria-current')).toBe('true');
  });
});
