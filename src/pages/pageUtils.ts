import type { DegreeNumber } from '@/features';

/** Định dạng tên nốt/tone ASCII ('Bb', 'F#') sang ký hiệu âm nhạc chuẩn ('B♭', 'F♯'). */
export function formatMusicalKey(key: string): string {
  return key.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯');
}

const INTERACTIVE_TARGET_SELECTOR = [
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  '[role="button"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="slider"]',
  '[contenteditable]:not([contenteditable="false"])',
].join(',');

/**
 * Bỏ qua phím tắt trang khi focus đang ở phần tử tương tác
 * (link, nút, ô nhập, tab, switch, checkbox, radio, slider, contenteditable).
 */
export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  if ((target as HTMLElement).isContentEditable) return true;
  return Boolean(target.closest(INTERACTIVE_TARGET_SELECTOR));
}

export function hasModifierKey(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey;
}

/** 'Digit3' / 'Numpad3' → 3 (chỉ 1–7), tránh ảnh hưởng bộ gõ tiếng Việt. */
export function degreeFromKeyCode(code: string): DegreeNumber | null {
  const match = /^(?:Digit|Numpad)([1-7])$/.exec(code);
  return match ? (Number(match[1]) as DegreeNumber) : null;
}

export function toggleInList<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/**
 * Chữ tạm cho trang, chờ content-curator thêm vào `strings.vi.ts` (xem báo cáo T-033).
 * Đường dẫn đề xuất ghi ở comment từng key.
 */
export const TODO_PAGE_STRINGS = {
  /** strings.songs.saveYourKey */
  saveYourKey: 'Lưu tone {key} cho bài này',
  /** strings.songs.saveYourKeyShort */
  saveYourKeyShort: 'Lưu tone',
  /** strings.songs.goToLine */
  goToLine: 'Tới dòng {line} trong ô ChordPro',
  /** strings.songs.toolbarLabel */
  songToolbar: 'Điều khiển bài',
  /** strings.songs.saving */
  saving: 'Đang lưu…',
  /** strings.shortcuts.keys.transpose */
  keyTranspose: '− / +',
  /** strings.shortcuts.keys.degreeToggle */
  keyDegreeToggle: 'D',
  /** strings.shortcuts.transpose */
  transposeAction: 'Hạ / nâng nửa cung',
  /** strings.shortcuts.degreeToggle */
  degreeToggleAction: 'Bật / tắt bậc',
} as const;

/** Lệch tone −11..11 → lệch tương đương −5..6 (khớp `SongKeyOption.offset`). */
export function normalizeKeyOffset(offset: number): number {
  const m = ((offset % 12) + 12) % 12;
  return m > 6 ? m - 12 : m;
}

/** Số lệch nửa cung có dấu chuẩn: '+2', '−3', '0'. */
export function formatSignedOffset(offset: number): string {
  if (offset > 0) return `+${offset}`;
  if (offset < 0) return `−${Math.abs(offset)}`;
  return '0';
}
