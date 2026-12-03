import { useEffect, useState } from 'react';
import type { TouchSnapshot } from '@/io';
import { useSettings } from '@/store/settings';
import { startTouchSession } from './touch';

/**
 * T-126: live touch-quality snapshot for any page (e.g. the song page while playing along).
 * Runs only while `enabled` and the input source is MIDI; updates at most ~4×/s (never per MIDI
 * event). Returns null when off. Nothing is stored (features with sessions use `startTouchSession`
 * + `touchSummary`).
 */
export function useTouchQuality(enabled: boolean): TouchSnapshot | null {
  const midi = useSettings((s) => s.inputSource === 'midi');
  const [snapshot, setSnapshot] = useState<TouchSnapshot | null>(null);
  const active = enabled && midi;
  useEffect(() => {
    if (!active) {
      setSnapshot(null);
      return;
    }
    const session = startTouchSession(setSnapshot);
    return () => {
      session.stop();
    };
  }, [active]);
  return active ? snapshot : null;
}
