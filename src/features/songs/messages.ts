import { strings, t } from '@/content';
import type { ParseError } from '@/engine';
import type {
  SongEditorError,
  SongEditorErrorReason,
  SongEditorErrorSeverity,
  SongLabelMode,
} from './contract';

/** Keys of `strings.songs` read through {@link songText}. */
export type SongStringKey =
  | 'titleLabel'
  | 'artistLabel'
  | 'chordproLabel'
  | 'missingTitle'
  | 'emptySong'
  | 'detectedKey'
  | 'noResults'
  | 'chordsUsed'
  | 'labelMode'
  | 'fontScale'
  | 'clearYourKey'
  | 'applyYourKey'
  | 'openSong'
  | 'reasonUnclosedBracket'
  | 'reasonUnknownChord'
  | 'reasonBadDirective'
  | 'labelModeName'
  | 'labelModeDegree'
  | 'labelModeRoman';

/** @deprecated Every key now exists in `strings.songs`; use {@link SongStringKey}. */
export type PendingSongStringKey = SongStringKey;

/** `strings.songs[key]`. */
export function songText(key: SongStringKey): string {
  return strings.songs[key];
}

const REASON_KEY: Readonly<Record<ParseError['reason'], SongStringKey>> = {
  'unclosed-bracket': 'reasonUnclosedBracket',
  'unknown-chord': 'reasonUnknownChord',
  'bad-directive': 'reasonBadDirective',
};

/**
 * Severity of a validation problem: an unknown chord symbol is only a warning (the song is saved
 * and the chord is shown as written); everything else blocks saving.
 */
export function severityOf(reason: SongEditorErrorReason): SongEditorErrorSeverity {
  return reason === 'unknown-chord' ? 'warning' : 'error';
}

/** True when at least one problem blocks saving. */
export function hasBlockingError(errors: readonly SongEditorError[]): boolean {
  return errors.some((e) => e.severity === 'error');
}

/**
 * ParseError → displayable editor error. Errors use strings.songs.parseError,
 * warnings use strings.songs.parseWarning (both with line + reason).
 */
export function parseErrorMessage(e: ParseError): SongEditorError {
  const reason = t(songText(REASON_KEY[e.reason]), { text: e.text });
  const severity = severityOf(e.reason);
  const template = severity === 'warning' ? strings.songs.parseWarning : strings.songs.parseError;
  return {
    line: e.line,
    reason: e.reason,
    severity,
    text: e.text,
    message: t(template, { line: e.line, reason }),
  };
}

/** Non-line error (missing title, empty song). Always blocking. */
export function draftError(
  reason: Exclude<SongEditorErrorReason, ParseError['reason']>,
): SongEditorError {
  return {
    line: 0,
    reason,
    severity: 'error',
    text: '',
    message: songText(reason === 'missing-title' ? 'missingTitle' : 'emptySong'),
  };
}

const LABEL_MODE_KEY: Readonly<Record<SongLabelMode, SongStringKey>> = {
  name: 'labelModeName',
  degree: 'labelModeDegree',
  roman: 'labelModeRoman',
};

/** Name of a label mode for the mode picker. */
export function labelModeName(mode: SongLabelMode): string {
  return songText(LABEL_MODE_KEY[mode]);
}
