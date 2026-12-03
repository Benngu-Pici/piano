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
export { DeviceCheckRaw, type DeviceCheckRawProps } from './DeviceCheck';
