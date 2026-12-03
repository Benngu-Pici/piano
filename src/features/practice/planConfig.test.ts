import { roadmap, type PracticeBlock } from '@/content';
import { defaultChordDrillConfig } from '../chordDrill/generator';
import { isValidSequenceConfig } from '../chordDrill/sequence';
import { drillCombos } from '../chordDrill/generator';
import { defaultEarDegreeConfig, nextEarPrompt } from '../earDegree/generator';
import { defaultProgressionQuizConfig, isValidQuizConfig } from '../progressionQuiz/generator';
import {
  chordDrillConfigFromBlock,
  earDegreeConfigFromBlock,
  launchedBlock,
  melodyEchoOptionsFromBlock,
  PLAN_MODES,
  practiceHref,
  progressionQuizConfigFromBlock,
} from './plan';

const allBlocks = (): { block: PracticeBlock; params: URLSearchParams }[] =>
  roadmap.flatMap((week) =>
    PLAN_MODES.flatMap((mode) =>
      week[mode].map((block, index) => {
        const href = practiceHref(block, week.index, mode, index);
        return { block, params: new URL(href ?? '/x', 'https://t.test').searchParams };
      }),
    ),
  );

describe('Today block → feature config (T-125/T-126)', () => {
  it('every chord drill block yields a playable config, incl. minorRoots / sequence / touch', () => {
    let sequences = 0;
    for (const { params } of allBlocks()) {
      const cfg = launchedBlock(params, 'chordDrill')?.config;
      if (!cfg) continue;
      const c = chordDrillConfigFromBlock(cfg, defaultChordDrillConfig());
      expect(c.keys).toEqual(cfg.keys);
      expect(c.minorRoots).toEqual(cfg.minorRoots);
      expect(c.touchQuality).toEqual(cfg.touchQuality);
      if (cfg.sequence) {
        sequences++;
        expect(c.sequence?.length).toBe(cfg.sequence.length);
        expect(isValidSequenceConfig(c)).toBe(true);
      } else expect(drillCombos(c).length).toBeGreaterThan(0);
    }
    expect(sequences).toBeGreaterThan(0);
  });

  it('ear blocks carry keyMode / minorScale / keys', () => {
    let minor = 0;
    for (const { params } of allBlocks()) {
      const cfg = launchedBlock(params, 'earDegree')?.config;
      if (!cfg) continue;
      const c = earDegreeConfigFromBlock(cfg, defaultEarDegreeConfig());
      expect(c.level).toBe(cfg.mode);
      expect(c.mode).toBe(cfg.keyMode ?? 'major');
      if (cfg.keys) expect(c.keys).toEqual(cfg.keys);
      if (c.mode === 'minor') {
        minor++;
        expect(nextEarPrompt(c, 0)?.key.mode).toBe('minor');
      }
    }
    expect(minor).toBeGreaterThan(0);
  });

  it('quiz blocks carry keys / modes and stay valid', () => {
    for (const { params } of allBlocks()) {
      const cfg = launchedBlock(params, 'progressionQuiz')?.config;
      if (!cfg) continue;
      const c = progressionQuizConfigFromBlock(cfg, defaultProgressionQuizConfig());
      expect(c.modes).toEqual(cfg.modes);
      if (cfg.keys) expect(c.keys).toEqual(cfg.keys);
      expect(isValidQuizConfig(c)).toBe(true);
    }
  });

  it('melody blocks carry rhythm levels', () => {
    let rhythm = 0;
    for (const { params } of allBlocks()) {
      const cfg = launchedBlock(params, 'melodyEcho')?.config;
      if (!cfg) continue;
      const o = melodyEchoOptionsFromBlock(cfg);
      expect(o.levels).toEqual(cfg.levels);
      if (cfg.rhythm?.length) {
        rhythm++;
        expect(o.rhythm).toEqual(cfg.rhythm);
      }
    }
    expect(rhythm).toBeGreaterThan(0);
  });
});
