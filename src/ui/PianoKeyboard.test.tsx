import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PianoKeyboard } from './PianoKeyboard';
import { MIDDLE_C_MIDI, PIANO_RANGES } from './pianoUtils';

afterEach(() => {
  cleanup();
});

describe('PianoKeyboard', () => {
  it.each([
    [61, PIANO_RANGES[61]],
    [76, PIANO_RANGES[76]],
    [88, PIANO_RANGES[88]],
  ] as const)('renders exact key count for %i-key range', (expectedCount, range) => {
    const { container } = render(<PianoKeyboard range={range} />);
    const keys = container.querySelectorAll('[data-midi]');
    expect(keys.length).toBe(expectedCount);
  });

  it('marks keys in correctNotes with correct status attribute and accessible status label', () => {
    const { container } = render(
      <PianoKeyboard
        range={PIANO_RANGES[61]}
        correctNotes={new Set([60, 64, 67])}
        wrongNotes={[62]}
        hintNotes={[72]}
        activeNotes={[65]}
      />,
    );

    const middleC = container.querySelector('[data-midi="60"]');
    expect(middleC).not.toBeNull();
    expect(middleC?.getAttribute('data-state')).toBe('correct');
    expect(middleC?.getAttribute('data-middle-c')).toBe('true');
    expect(middleC?.getAttribute('aria-label')).toContain('Đúng');
    expect(middleC?.textContent).toContain('✓');

    const wrongKey = container.querySelector('[data-midi="62"]');
    expect(wrongKey?.getAttribute('data-state')).toBe('wrong');
    expect(wrongKey?.getAttribute('aria-label')).toContain('Sai');
    expect(wrongKey?.textContent).toContain('✗');

    const activeKey = container.querySelector('[data-midi="65"]');
    expect(activeKey?.getAttribute('data-state')).toBe('active');
    expect(activeKey?.getAttribute('aria-label')).toContain('Đang bấm');

    const hintKey = container.querySelector('[data-midi="72"]');
    expect(hintKey?.getAttribute('data-state')).toBe('hint');
    expect(hintKey?.getAttribute('aria-label')).toContain('Gợi ý');
    expect(hintKey?.textContent).toContain('?');
  });

  it('shows note names and scale degrees when enabled with keyTonic', () => {
    const { container } = render(
      <PianoKeyboard
        range={{ low: 58, high: 70 }}
        showNoteNames
        showDegrees
        keyTonic="B♭"
      />,
    );

    // B♭3 = MIDI 58 là bậc 1 của tone B♭
    const tonicKey = container.querySelector('[data-midi="58"]');
    expect(tonicKey?.textContent).toContain('1');
    expect(tonicKey?.textContent).toContain('B♭');

    // E♭4 = MIDI 63 là bậc 4 của tone B♭
    const subdominantKey = container.querySelector('[data-midi="63"]');
    expect(subdominantKey?.textContent).toContain('4');
    expect(subdominantKey?.textContent).toContain('E♭');
  });

  it('triggers onKeyDown and onKeyUp when interacting with a key', () => {
    const onKeyDown = vi.fn();
    const onKeyUp = vi.fn();

    const { container } = render(
      <PianoKeyboard
        range={PIANO_RANGES[61]}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      />,
    );

    const key = container.querySelector(`[data-midi="${MIDDLE_C_MIDI}"]`);
    expect(key).not.toBeNull();

    if (key) {
      fireEvent.pointerDown(key);
      fireEvent.pointerUp(key);
    }

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledWith(MIDDLE_C_MIDI);
    expect(onKeyUp).toHaveBeenCalledTimes(1);
    expect(onKeyUp).toHaveBeenCalledWith(MIDDLE_C_MIDI);
  });

  it('keeps interactive piano keys out of the Tab order (tabIndex=-1) inside a named group', () => {
    const { container } = render(
      <PianoKeyboard range={PIANO_RANGES[61]} onKeyDown={vi.fn()} onKeyUp={vi.fn()} />,
    );

    const group = container.querySelector('svg[role="group"]');
    expect(group?.getAttribute('aria-label')).toBeTruthy();

    const keys = container.querySelectorAll('[data-midi]');
    expect(keys.length).toBe(61);
    expect(container.querySelectorAll('[data-midi][tabindex="0"]').length).toBe(0);
    expect(container.querySelectorAll('[data-midi][tabindex="-1"]').length).toBe(61);
  });
});
