/**
 * PianoEar music engine — pure functions, no React/DOM. UI code must import from here,
 * never from @tonaljs/tonal directly.
 */
export type {
  Alteration,
  ChordMatch,
  ChordQuality,
  ChordTarget,
  DegreeNumber,
  Inversion,
  Key,
  KeyMode,
  MatchReason,
  MatchResult,
  ParsedChord,
  ScaleDegree,
  Spelling,
} from './types';
export {
  alterNote,
  DEFAULT_NAMES,
  FLAT_NAMES,
  keyPrefersFlats,
  keyScale,
  keyToString,
  MAJOR_TONICS,
  midiToNoteName,
  MINOR_TONICS,
  mod12,
  normalizeAccidentals,
  parseKey,
  pitchClass,
  prettyKey,
  prettyNote,
  SHARP_NAMES,
  spellPitchClass,
  standardKey,
} from './notes';
export {
  buildSymbol,
  chordNotes,
  chordPitchClasses,
  chordToMidi,
  identifyChord,
  matchesTarget,
  parseChordSymbol,
  prettyChord,
  EXTENDED_QUALITIES,
  QUALITIES,
  QUALITY_ALIASES,
  splitChordSymbol,
} from './chords';
export type { IdentifyOptions, MatchOptions } from './chords';
export {
  DEFAULT_KEY_POOL,
  degreeNote,
  degreeToChord,
  DIATONIC_TRIADS,
  parseDegree,
  progressionInKey,
  randomKey,
  scaleDegreeOf,
  toDegree,
  toRoman,
} from './degrees';
export type { DegreeOptions, DegreeRef, ParsedDegree, RandomKeyOptions } from './degrees';
export { transpose, transposeChord, transposeKey, transposeNote } from './transpose';
export type { TransposeOptions } from './transpose';
export {
  detectKey,
  isNoChord,
  parseChordPro,
  renderChordLabel,
  songChords,
  songKey,
} from './chordpro';
export type {
  ChordLabelMode,
  LyricSegment,
  ParsedSong,
  ParseError,
  ParseErrorReason,
  SectionType,
  SongLine,
  SongMeta,
} from './chordpro';
export { voiceProgression } from './voicing';
export type { VoiceProgressionOptions } from './voicing';
export {
  degreeToStep,
  GAP_FILL_LEAP,
  generateMelody,
  getMelodyLevel,
  gradeMelody,
  MELODY_LEVELS,
  MELODY_RANGE,
  melodyToDegreeLabels,
} from './melody';
export type {
  DegreeToken,
  GeneratedMelody,
  GradeMelodyOptions,
  MelodyAnchor,
  MelodyGrade,
  MelodyLevel,
  MelodyLevelId,
  NoteVerdict,
} from './melody';
