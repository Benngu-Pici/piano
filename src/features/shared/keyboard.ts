import type { DegreeNumber } from '@/engine';

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'number',
  'password',
  'tel',
  'url',
  'date',
  'time',
]);

/**
 * True when a key event targets a text field (shortcuts must not fire there).
 * Checkboxes/buttons are NOT typing targets, so Enter/Esc still work after clicking them.
 */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!t || typeof (t as Element).tagName !== 'string') return false;
  const el = t as HTMLElement;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') return TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
  return false;
}

/** True when the event has a modifier that should disable single-key shortcuts. */
export function hasModifier(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey;
}

/** 'Digit3' / 'Numpad3' → 3 (1..7 only), else null. Uses `code` so Vietnamese IMEs don't interfere. */
export function degreeFromCode(code: string): DegreeNumber | null {
  const m = /^(?:Digit|Numpad)([1-7])$/.exec(code);
  return m ? (Number(m[1]) as DegreeNumber) : null;
}
