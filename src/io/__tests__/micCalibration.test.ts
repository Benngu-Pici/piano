import {
  centsFromNearest,
  estimateNoiseFloor,
  estimateTuningCents,
  median,
  quantile,
  wrapCents,
} from '../mic/calibration';
import { midiHz } from './micSignals';

describe('mic calibration helpers', () => {
  it('median / quantile / wrapCents', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNaN();
    expect(quantile([0, 10], 0.9)).toBeCloseTo(9);
    expect(wrapCents(60)).toBe(-40);
    expect(wrapCents(-55)).toBe(45);
    expect(wrapCents(10)).toBe(10);
  });

  it('centsFromNearest', () => {
    expect(centsFromNearest(440)).toBeCloseTo(0, 6);
    expect(centsFromNearest(440 * 2 ** (15 / 1200))).toBeCloseTo(15, 6);
  });

  it('estimateTuningCents: median of deviations, robust to outliers', () => {
    const freqs = [48, 52, 55, 60, 64, 67, 72, 76, 79, 84].map(
      (m) => midiHz(m) * 2 ** (-18 / 1200),
    );
    freqs.push(midiHz(60) * 2 ** (30 / 1200)); // một mẫu lạc
    expect(estimateTuningCents(freqs)).toBeCloseTo(-18, 0);
  });

  it('estimateTuningCents handles wrap around ±50 cents', () => {
    const offsets = [48, -49, 47, -48, 49, 46, -47, 48, 50, -46];
    const freqs = offsets.map((c, i) => midiHz(60 + i) * 2 ** (c / 1200));
    const r = estimateTuningCents(freqs)!;
    expect(Math.abs(wrapCents(r - 49))).toBeLessThan(3);
  });

  it('estimateTuningCents needs enough samples', () => {
    expect(estimateTuningCents([440, 441])).toBeNull();
  });

  it('estimateNoiseFloor = 90th percentile', () => {
    const v = Array.from({ length: 100 }, (_, i) => i / 1000);
    expect(estimateNoiseFloor(v)).toBeCloseTo(0.0891, 3);
    expect(estimateNoiseFloor([])).toBe(0);
  });
});
