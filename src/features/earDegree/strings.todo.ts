/**
 * TODO(strings): temporary UI text missing from `@/content/strings.vi` — content-curator should
 * add these under `strings.ear` and this file should then be deleted.
 */
export const EAR_TODO_STRINGS = {
  keysPool: 'Các tone được hỏi',
  autoNext: 'Tự sang câu tiếp khi trả lời đúng',
  range: 'Âm vực: {low}–{high}',
  skipped: 'Đã bỏ qua',
  /** answer was a MIDI note outside the scale, e.g. 'b3' */
  outOfScale: 'Nốt ngoài gam ({label})',
  endless: 'Không giới hạn',
  noSelection: 'Chọn ít nhất một tone và một bậc',
} as const;
