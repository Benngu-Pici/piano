import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { midiBus } from '../bus';
import { heldNotes } from '../heldNotes';
import { _resetMidiForTests } from '../midiInput';
import { useMidiInput } from '../useMidiInput';
import { strings } from '@/content';
import { DeviceCheckRaw } from '../DeviceCheck';
import { disableKeyboardFallback, isKeyboardFallbackEnabled } from '../keyboardFallback';

beforeEach(() => {
  vi.useFakeTimers();
  _resetMidiForTests();
  heldNotes.reset();
});
afterEach(() => {
  heldNotes.reset();
  vi.useRealTimers();
});

describe('useMidiInput', () => {
  it('reports unsupported without Web MIDI', () => {
    const { result } = renderHook(() => useMidiInput({ autoInit: false }));
    expect(result.current.status).toBe('unsupported');
    expect(result.current.supported).toBe(false);
  });

  it('batches held-note updates to one render per frame', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useMidiInput({ autoInit: false });
    });
    act(() => vi.advanceTimersByTime(20));
    const before = renders;
    act(() => {
      for (const n of [60, 64, 67, 72]) {
        midiBus.emit({ type: 'noteon', note: n, velocity: 80, time: 0, source: 'keyboard' });
      }
      midiBus.emit({ type: 'sustain', value: true, time: 0, source: 'keyboard' });
      midiBus.emit({ type: 'noteoff', note: 72, velocity: 0, time: 0, source: 'keyboard' });
    });
    expect(renders).toBe(before); // nothing yet
    act(() => vi.advanceTimersByTime(20));
    expect(renders).toBe(before + 1);
    expect(result.current.heldNotes).toEqual([60, 64, 67]);
    expect(result.current.soundingNotes).toEqual([60, 64, 67, 72]);
    expect(result.current.sustain).toBe(true);
  });
});

describe('DeviceCheckRaw', () => {
  it('renders without crashing', () => {
    render(<DeviceCheckRaw />);
    expect(screen.getByText(strings.device.title)).toBeTruthy();
    expect(screen.getByText(new RegExp(strings.device.statusUnsupported))).toBeTruthy();
  });

  const kbBox = () =>
    screen.getByRole('checkbox', {
      name: new RegExp(strings.device.fallbackKeyboard),
    }) as HTMLInputElement;

  it('BUG-006: keyboard fallback toggle is controlled when props are given', () => {
    disableKeyboardFallback();
    const onChange = vi.fn();
    const { rerender } = render(
      <DeviceCheckRaw keyboardFallback={false} onKeyboardFallbackChange={onChange} />,
    );
    expect(kbBox().checked).toBe(false);
    fireEvent.click(kbBox());
    expect(onChange).toHaveBeenCalledWith(true);
    // Controlled: không tự bật fallback, không tự đổi checkbox.
    expect(isKeyboardFallbackEnabled()).toBe(false);
    expect(kbBox().checked).toBe(false);
    rerender(<DeviceCheckRaw keyboardFallback onKeyboardFallbackChange={onChange} />);
    expect(kbBox().checked).toBe(true);
    fireEvent.click(kbBox());
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('keyboard fallback toggle is local when uncontrolled', () => {
    disableKeyboardFallback();
    render(<DeviceCheckRaw />);
    fireEvent.click(kbBox());
    expect(isKeyboardFallbackEnabled()).toBe(true);
    expect(kbBox().checked).toBe(true);
    fireEvent.click(kbBox());
    expect(isKeyboardFallbackEnabled()).toBe(false);
    disableKeyboardFallback();
  });
});
