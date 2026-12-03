import * as engine from './index';

describe('engine public API', () => {
  it('exposes the main functions', () => {
    for (const name of [
      'identifyChord',
      'chordToMidi',
      'matchesTarget',
      'transpose',
      'toDegree',
      'toRoman',
      'progressionInKey',
      'parseDegree',
      'randomKey',
      'scaleDegreeOf',
      'prettyNote',
      'prettyChord',
    ] as const) {
      expect(typeof engine[name]).toBe('function');
    }
    expect(engine.prettyChord(engine.progressionInKey(['1', '5'], 'Eb')[1] ?? '')).toBe('B♭');
  });
});
