// Public API của src/io — feature-dev chỉ import từ '@/io'.
export type { NoteEvent, NoteSource, NoteListener, Unsubscribe } from './types';
export { midiBus, createNoteBus, type NoteBus } from './bus';
export {
  heldNotes,
  createHeldNotesTracker,
  attachHeldNotes,
  type HeldNotesTracker,
} from './heldNotes';
export {
  initMidi,
  disposeMidi,
  selectMidiInput,
  getMidiState,
  subscribeMidiState,
  parseMidiMessage,
  midiStats,
  type MidiState,
  type MidiStatus,
  type MidiInputInfo,
} from './midiInput';
export { useMidiInput, type UseMidiInputOptions, type UseMidiInputResult } from './useMidiInput';
export {
  createChordCapture,
  type ChordCapture,
  type ChordCaptureOptions,
  type CapturedChord,
  type SustainMode,
} from './chordCapture';
export {
  KEYBOARD_MAP,
  OCTAVE_DOWN_CODE,
  OCTAVE_UP_CODE,
  enableKeyboardFallback,
  disableKeyboardFallback,
  isKeyboardFallbackEnabled,
  suspendKeyboardFallback,
  isKeyboardFallbackSuspended,
  getKeyboardOctave,
  keyboardCodeToMidi,
  isEditableTarget,
  type KeyboardKeyMap,
  type KeyboardFallbackOptions,
} from './keyboardFallback';
export * as audio from './audio';
export {
  ensureAudio,
  loadPiano,
  playNote,
  playChord,
  playSequence,
  playCadence,
  stopAll,
  setVolume,
  getVolume,
  getAudioStatus,
  onAudioStatus,
  getAudioContext,
  getMasterOutput,
  type AudioStatus,
  type PlayOptions,
  type SequenceOptions,
  type SequenceHandle,
  type CadenceKey,
} from './audio';
export { cadenceVoicings, parseTonicPc, type Mode } from './cadence';
export {
  createMetronome,
  createDefaultWakeTimer,
  METER_PRESETS,
  type Metronome,
  type MetronomeOptions,
  type MetronomeTick,
  type MeterName,
  type TickLevel,
  type WakeTimer,
  type ClockContext,
} from './metronome';
export { midiToLabel } from './noteName';
export {
  isAppAudioActive,
  markAppAudio,
  cutAppAudio,
  setAppAudioTailMs,
  getAppAudioTailMs,
} from './appAudioActivity';
// Micro (piano cơ / organ không có MIDI)
export {
  startMic,
  stopMic,
  getMicState,
  subscribeMicState,
  setMicOptions,
  measureNoiseFloor,
  calibrateTuning,
  subscribeMicChroma,
  micChroma,
  type MicOptions,
  type MicState,
  type MicStatus,
  type MicMode,
  type MicCalibration,
  type MicChromaFrame,
  type TuningResult,
  type CalibrateOptions,
} from './mic/micInput';
export {
  detectPitch,
  freqToMidi,
  midiToFreq,
  PITCH_MIN_FREQ,
  PITCH_MAX_FREQ,
  type PitchResult,
  type PitchOptions,
} from './mic/pitch';
export {
  chromaFromSpectrum,
  magnitudeSpectrum,
  matchChroma,
  matchChromaDetailed,
  type Chroma,
  type ChromaOptions,
  type ChromaMatch,
  type MatchChromaOptions,
} from './mic/chroma';
export {
  createMicTracker,
  DEFAULT_TRACKER_OPTIONS,
  type MicTracker,
  type MicTrackerOptions,
  type MicFrame,
} from './mic/tracker';
export { estimateTuningCents, estimateNoiseFloor } from './mic/calibration';
export { DeviceCheckRaw, type DeviceCheckRawProps } from './DeviceCheck';
export {
  startDrone,
  stopDrone,
  isDroneOn,
  droneNotes,
  droneTonicMidi,
  DRONE_FADE_SEC,
  type DroneOptions,
} from './drone';
export { createTapTempo, type TapTempo, type TapTempoOptions } from './tapTempo';
export {
  createTouchQualityMonitor,
  createTouchAnalyzer,
  analyzeTouchEvents,
  splitHands,
  TOUCH_QUALITY_DEFAULTS,
  type TouchAnalysisOptions,
  type TouchAnalyzer,
  type TouchSnapshot,
  type TouchSnapshotListener,
  type TouchQualityMonitor,
  type TouchQualityMonitorOptions,
  type PedalChangeEvent,
  type PedalChangeKind,
  type MuddyEvent,
} from './touchQuality';
