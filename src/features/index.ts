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
