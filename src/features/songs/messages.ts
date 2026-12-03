import { strings, t } from '@/content';
import type { ParseError } from '@/engine';
import type { SongEditorError, SongEditorErrorReason, SongLabelMode } from './contract';

/**
 * Keys requested from content-curator (T-071) that are not in `strings.songs` yet. They are read
 * from `strings.songs` as soon as they exist; until then the fallback below is shown.
 */
const PENDING = {
  titleLabel: 'Tên bài',
  artistLabel: 'Ca sĩ / tác giả',
  chordproLabel: 'Lời và hợp âm (ChordPro)',
  missingTitle: 'Bài cần có tên (ô "Tên bài" hoặc dòng {title: …}).',
  emptySong: 'Chưa có nội dung bài.',
  detectedKey: 'Tone nhận ra: {key}',
  noResults: 'Không có bài nào khớp "{query}".',
  chordsUsed: 'Hợp âm trong bài',
  labelMode: 'Hiện hợp âm theo',
  fontScale: 'Cỡ chữ',
  clearYourKey: 'Bỏ tone của bạn',
  applyYourKey: 'Về tone của bạn',
  openSong: 'Mở bài',
  reasonUnclosedBracket: 'thiếu dấu "]"',
  reasonUnknownChord: 'hợp âm lạ "{text}"',
  reasonBadDirective: 'lệnh {…} không hợp lệ "{text}"',
  labelModeName: 'Tên hợp âm',
  labelModeDegree: 'Bậc (1–7)',
  labelModeRoman: 'Số La Mã',
} as const;

export type PendingSongStringKey = keyof typeof PENDING;

/** `strings.songs[key]` when content-curator has added it, else the pending fallback. */
export function songText(key: PendingSongStringKey): string {
  const v = (strings.songs as Readonly<Record<string, unknown>>)[key];
  return typeof v === 'string' ? v : PENDING[key];
}

const REASON_KEY: Readonly<Record<ParseError['reason'], PendingSongStringKey>> = {
  'unclosed-bracket': 'reasonUnclosedBracket',
  'unknown-chord': 'reasonUnknownChord',
  'bad-directive': 'reasonBadDirective',
};

/** ParseError → displayable editor error (strings.songs.parseError with line + reason). */
export function parseErrorMessage(e: ParseError): SongEditorError {
  const reason = t(songText(REASON_KEY[e.reason]), { text: e.text });
  return {
    line: e.line,
    reason: e.reason,
    text: e.text,
    message: t(strings.songs.parseError, { line: e.line, reason }),
  };
}

/** Non-line error (missing title, empty song). */
export function draftError(
  reason: Exclude<SongEditorErrorReason, ParseError['reason']>,
): SongEditorError {
  return {
    line: 0,
    reason,
    text: '',
    message: songText(reason === 'missing-title' ? 'missingTitle' : 'emptySong'),
  };
}

const LABEL_MODE_KEY: Readonly<Record<SongLabelMode, PendingSongStringKey>> = {
  name: 'labelModeName',
  degree: 'labelModeDegree',
  roman: 'labelModeRoman',
};

/** Name of a label mode for the mode picker. */
export function labelModeName(mode: SongLabelMode): string {
  return songText(LABEL_MODE_KEY[mode]);
}
