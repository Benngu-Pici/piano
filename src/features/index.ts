// Public API of features — pages import from here (or from each feature's contract.ts).
export * from './chordDrill/contract';
export { useChordDrill } from './chordDrill/useChordDrill';
export { ChordDrillRaw } from './chordDrill/ChordDrillRaw';
export { defaultChordDrillConfig } from './chordDrill/generator';
export { feedbackMessage as chordDrillFeedbackMessage } from './chordDrill/messages';
export type { ChordDrillDeps } from './chordDrill/controller';

export * from './earDegree/contract';
export { useEarDegree } from './earDegree/useEarDegree';
export { EarDegreeRaw } from './earDegree/EarDegreeRaw';
export { defaultEarDegreeConfig, DEFAULT_EAR_RANGES, ALL_DEGREES } from './earDegree/generator';
export type { EarDegreeDeps } from './earDegree/controller';
export type { EarAudio } from './earDegree/audio';

export * from './progressionQuiz/contract';
export { useProgressionQuiz } from './progressionQuiz/useProgressionQuiz';
export { ProgressionQuizRaw } from './progressionQuiz/ProgressionQuizRaw';
export { defaultProgressionQuizConfig, QUIZABLE_PROGRESSIONS } from './progressionQuiz/generator';
export type { ProgressionQuizDeps } from './progressionQuiz/controller';
export type { QuizAudio } from './progressionQuiz/audio';

export * from './songs/contract';
export { useSongLibrary } from './songs/useSongLibrary';
export type { SongLibraryOptions } from './songs/useSongLibrary';
export { useSongView } from './songs/useSongView';
export type { SongViewOptions } from './songs/useSongView';
export { SongsRaw } from './songs/SongsRaw';
export type { SongsRawProps } from './songs/SongsRaw';
export { SongViewRaw } from './songs/SongViewRaw';
export type { SongViewRawProps } from './songs/SongViewRaw';
export { labelModeName as songLabelModeName, songText } from './songs/messages';

// T-106 nguồn vào (MIDI / micro / bàn phím / chạm)
export * from './inputSource/contract';
export { useInputSource } from './inputSource/useInputSource';

// T-103 thích ứng + ôn điểm yếu
export {
  applyAnswer,
  chordItem,
  degreeItem,
  itemKind,
  itemWeight,
  keyItem,
  levelDecision,
  melodyItem,
  pickWeighted,
  progItem,
  LEITNER_INTERVAL_DAYS,
  LEVEL_DOWN_ACCURACY,
  LEVEL_UP_ACCURACY,
  type LevelDecision,
  type PickOptions,
  type WeightedItem,
} from './shared/adaptive';
export {
  createMasteryTracker,
  dbMasteryStore,
  loadMastery,
  recordMastery,
  type MasteryStore,
  type MasteryTracker,
} from './shared/mastery';
export { MIC_CHORD_HOLD_MS, createChromaHold, type ChromaHold } from './shared/chromaHold';

// T-125 đàn lại giai điệu có tiết tấu, nối hợp âm, giọng thứ
export * from './melodyEcho/contract';
export { useMelodyEcho } from './melodyEcho/useMelodyEcho';
// T-126 chất lượng tiếng đàn
export { TouchQualityRaw } from './shared/TouchQualityRaw';
export { startTouchSession, touchSummary, type TouchSession } from './shared/touch';
export { useTouchQuality } from './shared/useTouchQuality';
