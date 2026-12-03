/**
 * T-126: touch-quality session helper shared by features (Chord Drill, song view). Wraps io
 * `createTouchQualityMonitor` (MIDI only, throttled ~4 Hz) so a feature gets snapshots without a
 * React state update per MIDI event, and turns the final snapshot into a JSON summary for the
 * session row.
 */
import { createTouchQualityMonitor, midiBus, type NoteBus, type TouchSnapshot } from '@/io';
import type { JsonObject } from '@/db/db';

/** Minimal monitor surface used here (io `TouchQualityMonitor`). */
export interface TouchMonitorLike {
  start(): void;
  stop(): void;
  reset(): void;
  snapshot(): TouchSnapshot;
  subscribe(listener: (s: TouchSnapshot) => void): () => void;
}

export type CreateTouchMonitor = (bus: NoteBus) => TouchMonitorLike;

export const defaultTouchMonitor: CreateTouchMonitor = (bus) => createTouchQualityMonitor({ bus });

/** A running analysis: `stop()` returns the final snapshot. */
export interface TouchSession {
  stop(): TouchSnapshot;
}

/**
 * Starts analysing `bus` (default midiBus); `onSnapshot` gets throttled snapshots (the first one
 * immediately, with `notes: 0`, so the page knows the analysis is on).
 */
export function startTouchSession(
  onSnapshot: (s: TouchSnapshot) => void,
  bus: NoteBus = midiBus,
  create: CreateTouchMonitor = defaultTouchMonitor,
): TouchSession {
  const monitor = create(bus);
  monitor.reset();
  monitor.start();
  const unsubscribe = monitor.subscribe(onSnapshot);
  onSnapshot(monitor.snapshot());
  let final: TouchSnapshot | null = null;
  return {
    stop() {
      if (final) return final;
      final = monitor.snapshot();
      unsubscribe();
      monitor.stop();
      return final;
    },
  };
}

const round = (x: number | null, digits = 1): number | null =>
  x === null ? null : Math.round(x * 10 ** digits) / 10 ** digits;

/** JSON summary of a snapshot for `SessionRow.summary.touch`. */
export function touchSummary(s: TouchSnapshot): JsonObject {
  return {
    notes: s.notes,
    avgLH: round(s.hands.avgLH),
    avgRH: round(s.hands.avgRH),
    balance: round(s.hands.balance),
    lhTooHeavy: s.hands.lhTooHeavy,
    muddyLowVoicing: s.muddyLowVoicing,
    pedalChanges: s.pedal.changes,
    pedalClean: s.pedal.cleanChanges,
    pedalBlurred: s.pedal.blurredChanges,
    pedalNone: s.pedal.noPedalChanges,
    pedalCleanRatio: round(s.pedal.cleanRatio, 3),
  };
}
