import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { ProgressionQuizApi, ProgressionQuizConfig } from './contract';
import {
  createProgressionQuizController,
  type ProgressionQuizController,
  type ProgressionQuizDeps,
} from './controller';

/**
 * Headless Đố vòng hòa âm. MIDI chords are captured and graded inside the controller (no React
 * state per note); the component re-renders on question / chord graded / playback chord / score
 * changes only. `config` changes (deep-compared) are applied via `setConfig`; `deps` is read once.
 */
export function useProgressionQuiz(
  config: ProgressionQuizConfig,
  deps?: ProgressionQuizDeps,
): ProgressionQuizApi {
  const ref = useRef<ProgressionQuizController | null>(null);
  if (ref.current === null) ref.current = createProgressionQuizController(config, deps);
  const ctrl = ref.current;

  const state = useSyncExternalStore(ctrl.subscribe, ctrl.getState, ctrl.getState);

  const configKey = JSON.stringify(config);
  const lastKey = useRef(configKey);
  useEffect(() => {
    if (lastKey.current === configKey) return;
    lastKey.current = configKey;
    ctrl.setConfig(JSON.parse(configKey) as ProgressionQuizConfig);
  }, [ctrl, configKey]);

  useEffect(() => () => ctrl.dispose(), [ctrl]);

  const actions = useMemo(
    () => ({
      start: ctrl.start,
      next: ctrl.next,
      replay: ctrl.replay,
      playBassOnly: ctrl.playBassOnly,
      choose: ctrl.choose,
      submitChord: ctrl.submitChord,
      reveal: ctrl.reveal,
      stop: ctrl.stop,
      setConfig: ctrl.setConfig,
    }),
    [ctrl],
  );

  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
}
