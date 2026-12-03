import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChordDisplay } from './ChordDisplay';

afterEach(() => {
  cleanup();
});

describe('ChordDisplay', () => {
  it('renders formatted chord symbol, inversion label, and degree label', () => {
    render(
      <ChordDisplay
        symbol="E♭"
        inversionLabel="đảo 1"
        degreeLabel="bậc 4 của B♭"
        status="idle"
      />,
    );

    expect(screen.getByText('E♭')).not.toBeNull();
    expect(screen.getByText('đảo 1')).not.toBeNull();
    expect(screen.getByText('bậc 4 của B♭')).not.toBeNull();
  });

  it.each([
    ['correct', 'Đúng'],
    ['wrong', 'Chưa đúng'],
    ['hint', 'Gợi ý'],
  ] as const)('displays non-color status text for %s state', (status, expectedLabel) => {
    const { container } = render(<ChordDisplay symbol="F♯m7" status={status} />);

    const root = container.querySelector('[data-status]');
    expect(root?.getAttribute('data-status')).toBe(status);
    expect(screen.getByText(expectedLabel)).not.toBeNull();
  });
});
