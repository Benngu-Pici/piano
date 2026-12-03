import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { EarDegreeApi, EarDegreeConfig } from './contract';
import {
  createEarDegreeController,
  type EarDegreeController,
  type EarDegreeDeps,
} from './controller';

/**
 * Headless Nghe bậc. MIDI answers are handled inside the controller (bus subscription); the
 * component re-renders only on question / phase / feedback / score changes.
 * `config` changes (deep-compared) are applied via `setConfig`; `deps` is read once on mount.
 */
export function useEarDegree(config: EarDegreeConfig, deps?: EarDegreeDeps): EarDegreeApi {
  const ref = useRef<EarDegreeController | null>(null);
  if (ref.current === null) ref.current = createEarDegreeController(config, deps);
  const ctrl = ref.current;

  const state = useSyncExternalStore(ctrl.subscribe, ctrl.getState, ctrl.getState);

  const configKey = JSON.stringify(config);
  const lastKey = useRef(configKey);
  useEffect(() => {
    if (lastKey.current === configKey) return;
    lastKey.current = configKey;
    ctrl.setConfig(JSON.parse(configKey) as EarDegreeConfig);
  }, [ctrl, configKey]);

  useEffect(() => () => ctrl.dispose(), [ctrl]);

  const actions = useMemo(
    () => ({
      start: ctrl.start,
      next: ctrl.next,
      replay: ctrl.replay,
      replayCadence: ctrl.replayCadence,
      answer: ctrl.answer,
      answerNote: ctrl.answerNote,
      stop: ctrl.stop,
      setConfig: ctrl.setConfig,
    }),
    [ctrl],
  );

  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
}
