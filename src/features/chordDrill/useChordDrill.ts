import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useSettings } from '@/store/settings';
import type { ChordDrillApi, ChordDrillConfig } from './contract';
import {
  createChordDrillController,
  type ChordDrillController,
  type ChordDrillDeps,
} from './controller';

/**
 * Headless Chord Drill. MIDI is graded inside the controller (bus subscription, no React state
 * per note); the component re-renders only when prompt / feedback / score change.
 *
 * `config` is the initial config; later changes (deep-compared) are applied via `setConfig`.
 * `deps` is read once on mount (tests inject a bus/clock/persistence).
 * `settings.inputSource` changes are forwarded to the controller (mic → chroma grading), unless
 * `deps.getInputSource` is injected.
 */
export function useChordDrill(config: ChordDrillConfig, deps?: ChordDrillDeps): ChordDrillApi {
  const ref = useRef<ChordDrillController | null>(null);
  if (ref.current === null) ref.current = createChordDrillController(config, deps);
  const ctrl = ref.current;

  const state = useSyncExternalStore(ctrl.subscribe, ctrl.getState, ctrl.getState);

  const followSettings = useRef(deps?.getInputSource === undefined).current;
  const inputSource = useSettings((s) => s.inputSource);
  useEffect(() => {
    if (followSettings) ctrl.setInputSource(inputSource);
  }, [ctrl, inputSource, followSettings]);

  const configKey = JSON.stringify(config);
  const lastKey = useRef(configKey);
  useEffect(() => {
    if (lastKey.current === configKey) return;
    lastKey.current = configKey;
    ctrl.setConfig(JSON.parse(configKey) as ChordDrillConfig);
  }, [ctrl, configKey]);

  useEffect(() => () => ctrl.dispose(), [ctrl]);

  const actions = useMemo(
    () => ({
      start: ctrl.start,
      next: ctrl.next,
      skip: ctrl.skip,
      hint: ctrl.hint,
      stop: ctrl.stop,
      submit: ctrl.submit,
      setConfig: ctrl.setConfig,
    }),
    [ctrl],
  );

  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
}
