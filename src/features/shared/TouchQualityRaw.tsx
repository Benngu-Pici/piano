import { strings, t } from '@/content';
import type { TouchSnapshot } from '@/io';

/** Unstyled touch-quality lines (T-126): hand balance, muddy low chords, pedal changes. */
export function TouchQualityRaw({ touch }: { touch: TouchSnapshot | null }) {
  if (!touch) return null;
  const { hands, pedal } = touch;
  const balance = hands.balance;
  const pedaled = pedal.cleanChanges + pedal.blurredChanges;
  return (
    <section aria-label={strings.touch.title} data-testid="touch-quality">
      <h2>{strings.touch.title}</h2>
      {balance !== null && (
        <p>
          {hands.lhTooHeavy || balance > 6
            ? t(strings.touch.leftHeavier, { n: Math.round(balance) })
            : balance < -6
              ? t(strings.touch.rightHeavier, { n: Math.round(-balance) })
              : strings.touch.balanced}
        </p>
      )}
      {touch.muddyLowVoicing > 0 && <p>{strings.touch.muddyLow}</p>}
      {pedal.changes > 0 && (
        <p>
          {pedaled === 0
            ? strings.touch.noPedal
            : t(strings.touch.pedalClean, { clean: pedal.cleanChanges, total: pedaled })}
        </p>
      )}
      {pedal.blurredChanges > 0 && <p>{strings.touch.pedalBlurred}</p>}
    </section>
  );
}
