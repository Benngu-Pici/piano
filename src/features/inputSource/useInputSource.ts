import { useMemo } from 'react';
import { micOptionsOf } from '@/store/effects';
import { INPUT_SOURCES, isKeyboardFallbackActive, useSettings } from '@/store/settings';
import type { InputSourceApi } from './contract';

/**
 * Input source + mic calibration bound to the settings store (T-106). Re-renders only when these
 * settings change (never per note / mic frame).
 */
export function useInputSource(): InputSourceApi {
  const inputSource = useSettings((s) => s.inputSource);
  const keyboardFallback = useSettings((s) => s.keyboardFallback);
  const micTuningCents = useSettings((s) => s.micTuningCents);
  const micNoiseFloor = useSettings((s) => s.micNoiseFloor);
  const micChordThreshold = useSettings((s) => s.micChordThreshold);
  const setInputSource = useSettings((s) => s.setInputSource);
  const setMicChordThreshold = useSettings((s) => s.setMicChordThreshold);
  const setMicTuningCents = useSettings((s) => s.setMicTuningCents);
  const setMicNoiseFloor = useSettings((s) => s.setMicNoiseFloor);

  const deviceCheckMicProps = useMemo(
    () => ({
      micOptions: micOptionsOf({ micTuningCents, micNoiseFloor }),
      onMicNoiseFloor: (v: number) => setMicNoiseFloor(v),
      onMicTuning: (cents: number) => setMicTuningCents(cents),
    }),
    [micTuningCents, micNoiseFloor, setMicNoiseFloor, setMicTuningCents],
  );

  return {
    inputSource,
    sources: INPUT_SOURCES,
    setInputSource,
    keyboardFallbackActive: isKeyboardFallbackActive({ inputSource, keyboardFallback }),
    micChordThreshold,
    setMicChordThreshold,
    inversionCheck: inputSource !== 'mic',
    deviceCheckMicProps,
  };
}
