import { createChromaHold, MIC_CHORD_HOLD_MS } from './chromaHold';

const C_MAJOR = [0, 4, 7];
/** Chroma with energy on the given pitch classes. */
const chroma = (pcs: number[]) => {
  const c = new Float64Array(12);
  for (const p of pcs) c[p] = 1;
  return c;
};
const frame = (pcs: number[], time: number, suppressed = false) => ({
  chroma: chroma(pcs),
  time,
  suppressed,
});

describe('chroma hold (mic chords)', () => {
  it('fires once the match is held ≥ 250 ms and reports when the threshold was reached', () => {
    const hold = createChromaHold({ threshold: 0.75 });
    expect(MIC_CHORD_HOLD_MS).toBe(250);
    expect(hold.feed(frame([2, 5, 9], 0), C_MAJOR)).toBeNull();
    expect(hold.feed(frame(C_MAJOR, 100), C_MAJOR)).toBeNull();
    expect(hold.lastScore()).toBeGreaterThan(0.99);
    expect(hold.feed(frame(C_MAJOR, 300), C_MAJOR)).toBeNull();
    expect(hold.feed(frame(C_MAJOR, 350), C_MAJOR)).toBe(100);
    // still held: does not fire again until released
    expect(hold.feed(frame(C_MAJOR, 700), C_MAJOR)).toBeNull();
    expect(hold.feed(frame([], 750), C_MAJOR)).toBeNull();
    expect(hold.feed(frame(C_MAJOR, 800), C_MAJOR)).toBeNull();
    expect(hold.feed(frame(C_MAJOR, 1050), C_MAJOR)).toBe(800);
  });

  it('a dip below the threshold or a suppressed frame restarts the hold', () => {
    const hold = createChromaHold({ threshold: 0.75, holdMs: 200 });
    hold.feed(frame(C_MAJOR, 0), C_MAJOR);
    hold.feed(frame([0], 100), C_MAJOR); // only the root → coverage too low
    expect(hold.feed(frame(C_MAJOR, 250), C_MAJOR)).toBeNull();
    hold.feed(frame(C_MAJOR, 300, true), C_MAJOR);
    expect(hold.feed(frame(C_MAJOR, 460), C_MAJOR)).toBeNull();
    expect(hold.feed(frame(C_MAJOR, 660), C_MAJOR)).toBe(460);
  });

  it('wrong chord never matches', () => {
    const hold = createChromaHold({ threshold: 0.75, holdMs: 0 });
    expect(hold.feed(frame([0, 3, 7], 0), C_MAJOR)).toBeNull();
    expect(hold.feed(frame([0, 3, 7], 500), C_MAJOR)).toBeNull();
  });
});
