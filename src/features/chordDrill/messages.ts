import { strings, t } from '@/content';
import type { ChordDrillFeedback } from './contract';
import { DRILL_TODO_STRINGS } from './strings.todo';

const list = (names: readonly string[]) => names.join(' ');

/** Vietnamese one-line explanation of a feedback (empty for 'idle'). */
export function feedbackMessage(f: ChordDrillFeedback): string {
  if (f.status === 'idle') return '';
  if (f.status === 'correct') {
    const base = `${strings.feedback.correctIcon} ${strings.feedback.correct}`;
    return f.reactionMs === null
      ? base
      : `${base} ${t(strings.drill.reaction, { ms: f.reactionMs })}`;
  }
  const head = `${strings.feedback.wrongIcon} ${strings.feedback.wrong}`;
  switch (f.reason) {
    case 'missing-notes':
      return `${head} — ${t(strings.feedback.almost, { missing: list(f.missingNames) })}`;
    case 'extra-notes':
      return `${head} — ${t(strings.feedback.extraNotes, { extra: list(f.extraNames) })}`;
    case 'wrong-inversion':
      return `${head} — ${t(strings.feedback.wrongInversion, { got: f.playedNames[0] ?? '' })}`;
    case 'wrong-notes':
      return `${head} — ${t(DRILL_TODO_STRINGS.wrongNotes, {
        missing: list(f.missingNames),
        extra: list(f.extraNames),
      })}`;
    case 'timeout':
      return `${head} — ${DRILL_TODO_STRINGS.timeout}`;
    case 'skipped':
      return DRILL_TODO_STRINGS.skipped;
    default:
      return head;
  }
}
