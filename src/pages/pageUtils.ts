import type { DegreeNumber } from '@/features';

/**
 * Chuỗi tạm còn thiếu trong `src/content/strings.vi.ts` — đã liệt kê trong JOB-002.result.md
 * để Claude bổ sung rồi nối lại.
 */
export const TODO_PAGE_STRINGS = {
  comingSoon: 'Sắp có',
  unlimited: 'Không giới hạn',
  timeLimit: 'Giới hạn thời gian mỗi câu',
  keysPool: 'Các tone được hỏi',
  autoNext: 'Tự sang câu tiếp khi trả lời đúng',
  earRange: 'Âm vực: {low}–{high}',
  skipped: 'Đã bỏ qua',
  outOfScale: 'Nốt ngoài gam ({label})',
  earNoSelection: 'Chọn ít nhất một tone và một bậc',
  keyboardMapTitle: 'Sơ đồ phím máy tính',
  octaveCurrent: 'Quãng tám hiện tại: C{octave}',
  recentHistory: 'Lịch sử gần đây',
  hintDisabledByFallback: 'Đang dùng phím H làm nốt La — bấm nút Gợi ý trên màn hình',
  midiShortConnected: 'MIDI đã nối',
  midiShortDisconnected: 'Chưa có MIDI',
} as const;

/** Định dạng tên nốt/tone ASCII ('Bb', 'F#') sang ký hiệu âm nhạc chuẩn ('B♭', 'F♯'). */
export function formatMusicalKey(key: string): string {
  return key.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯');
}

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

/** Bỏ qua phím tắt khi người dùng đang gõ trong ô nhập văn bản. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).tagName !== 'string') return false;
  const el = target as HTMLElement;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') return TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
  return false;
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
