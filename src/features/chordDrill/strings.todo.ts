/**
 * TODO(strings): temporary UI text missing from `@/content/strings.vi` — content-curator should
 * add these under `strings.drill` and this file should then be deleted.
 */
export const DRILL_TODO_STRINGS = {
  /** reason 'wrong-notes' */
  wrongNotes: 'Sai nốt — thiếu {missing}, thừa {extra}',
  /** reason 'timeout' */
  timeout: 'Hết giờ',
  /** reason 'skipped' */
  skipped: 'Đã bỏ qua',
  timeLimit: 'Giới hạn thời gian mỗi câu',
  noLimit: 'Không giới hạn',
  /** count = undefined */
  endless: 'Không giới hạn',
} as const;
