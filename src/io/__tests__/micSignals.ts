// Tín hiệu tổng hợp cho test micro (không phải file test).

/** PRNG xác định (mulberry32) để test ổn định. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export interface ToneSpec {
  freq: number;
  /** Biên độ các hài âm (bậc 1, 2, 3, …). */
  partials?: number[];
  /** Hệ số không hài hòa kiểu dây đàn: f_n = n·f·sqrt(1 + B·n²). */
  inharmonicity?: number;
  amp?: number;
}

/** Biên độ hài âm kiểu piano: bậc 1 YẾU hơn bậc 2. */
export const PIANO_PARTIALS = [0.4, 1, 0.6, 0.45, 0.3, 0.2, 0.12, 0.08];

export function synth(
  tones: ToneSpec[],
  n: number,
  sampleRate = 48000,
  opts: { noise?: number; seed?: number; offset?: number } = {},
): Float32Array {
  const out = new Float32Array(n);
  const rand = rng(opts.seed ?? 7);
  const offset = opts.offset ?? 0;
  tones.forEach((tone, ti) => {
    const partials = tone.partials ?? [1];
    const B = tone.inharmonicity ?? 0;
    const amp = tone.amp ?? 0.3;
    partials.forEach((a, i) => {
      const h = i + 1;
      const f = h * tone.freq * Math.sqrt(1 + B * h * h);
      if (f >= sampleRate / 2) return;
      const phase = (ti * 1.3 + i * 0.7) % (2 * Math.PI);
      for (let k = 0; k < n; k++) {
        out[k] =
          out[k]! + amp * a * Math.sin((2 * Math.PI * f * (k + offset)) / sampleRate + phase);
      }
    });
  });
  if (opts.noise) for (let k = 0; k < n; k++) out[k] = out[k]! + (rand() * 2 - 1) * opts.noise;
  return out;
}

export const centsBetween = (a: number, b: number) => 1200 * Math.log2(a / b);
