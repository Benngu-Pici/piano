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

/**
 * Chữ tạm cho trang khi `strings.vi.ts` chưa có key (Claude sẽ chuyển vào `strings.songs`).
 * Key đề xuất: `songs.discardTitle`, `songs.discardMessage`, `songs.discardConfirm`,
 * `songs.problemError`, `songs.problemWarning`.
 */
export const TODO_PAGE_STRINGS = {
  songs: {
    discardTitle: 'Bỏ bản nháp?',
    discardMessage: 'Nội dung bạn vừa nhập chưa được lưu và sẽ mất nếu đóng.',
    discardConfirm: 'Bỏ bản nháp',
    problemError: 'Lỗi',
    problemWarning: 'Cảnh báo',
  },
} as const;
