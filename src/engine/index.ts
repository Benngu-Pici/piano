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
  minorCadence,
  minorProgressionInKey,
  minorRomanToChord,
  parseDegree,
  parseMinorRoman,
  progressionInKey,
  randomKey,
  scaleDegreeOf,
  toDegree,
  toMinorRoman,
  toRoman,
} from './degrees';
export type {
  DegreeOptions,
  DegreeRef,
  MinorRomanChord,
  MinorScale,
  ParsedDegree,
  RandomKeyOptions,
  ScaleDegreeOptions,
} from './degrees';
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
  gradeMelodyWithRhythm,
  MELODY_LEVELS,
  MELODY_RANGE,
  melodyToDegreeLabels,
} from './melody';
export type {
  DegreeToken,
  GeneratedMelody,
  GenerateMelodyOptions,
  GradeMelodyOptions,
  GradeMelodyRhythmOptions,
  MelodyAnchor,
  MelodyGrade,
  MelodyLevel,
  MelodyLevelId,
  MelodyRhythmGrade,
  NoteVerdict,
  TimedNote,
} from './melody';
export {
  BEATS_PER_BAR,
  durationsToOnsets,
  generateRhythm,
  getRhythmLevel,
  gradeRhythm,
  PHRASE_BEATS,
  RHYTHM_LEVELS,
} from './rhythm';
export type {
  GenerateRhythmOptions,
  GradeRhythmOptions,
  RhythmGrade,
  RhythmLevel,
  RhythmLevelId,
  RhythmVerdict,
} from './rhythm';
export {
  commonTones,
  EXTRA_NOTE_PENALTY,
  gradeVoiceLeading,
  heldNotes,
  optimalNextVoicing,
  suggestNextVoicing,
  RIGHT_HAND_RANGE,
  RIGHT_HAND_REACH,
  rightHandFloor,
  rightHandPitchClasses,
  rightHandRangeAfter,
  splitHands,
  voiceLeadingCost,
} from './voiceLeading';
export type {
  HandSplit,
  SplitHandsOptions,
  VoiceLeadingGrade,
  VoiceLeadingVerdict,
} from './voiceLeading';
