# UI_BRIEF — PianoEar (giao cho AG-Designer)

## 1. Người dùng & bối cảnh
- 18 tuổi, từng học piano 5 năm, nhạc lý vững. Mục tiêu: đệm hát ballad/V-pop trước Tết 2027.
- Tập **buổi tối ở phòng trọ**, 30–60 phút, **tay đặt trên MIDI controller 76/88 phím**, mắt nhìn laptop cách **60–80 cm**.
- Hệ quả thiết kế:
  - Tên hợp âm / bậc / câu hỏi phải **đọc được từ xa**: cỡ Display ≥ 96 px desktop (tên hợp âm), phụ đề ≥ 28 px, thân chữ ≥ 18 px.
  - Không bắt dùng chuột trong lúc tập: mọi thao tác chính có phím tắt; MIDI cũng là "bàn phím trả lời".
  - Ít thứ gây phân tán; một việc chính mỗi màn hình.
- Ngôn ngữ: tiếng Việt, mọi chữ lấy từ `src/content/strings.vi.ts`.

## 2. Theme
- **Dark mode mặc định** (tập tối), có light mode (toggle trong Cài đặt, lưu vào settings store; class `.dark` trên `<html>`).
- Tương phản WCAG AA tối thiểu; chữ Display nên AAA.
- Màu trạng thái: **đúng**, **sai**, **gợi ý**, **đang bấm** — luôn kèm icon/chữ (✓ / ✗ / "Gợi ý"), không chỉ dựa vào màu.

## 3. Danh sách màn hình & route
| Route | Màn hình | Tính năng | Ưu tiên |
|---|---|---|---|
| `/` | Trang chủ — "Hôm nay tập gì" theo lộ trình 9 tuần, khối 30 phút / 60 phút, chuỗi ngày tập | F6 | 3 |
| `/drill` | Chord Drill | F1 | 1 |
| `/ear` | Nghe bậc | F2 | 2 |
| `/quiz` | Đố vòng hòa âm | F3 | 5 |
| `/songs`, `/songs/:id` | Kho bài + đổi tone | F4 | 6 |
| `/rhythm` | Metronome / Điệu đệm | F5 | 7 |
| `/log` | Nhật ký tập | F6 | 8 |
| `/device` | Kiểm tra thiết bị MIDI | io | 4 |
| `/settings` | Cài đặt (số phím 61/76/88, theme, thiết bị, âm lượng, cửa sổ gom hợp âm) | store | 9 |

Điều hướng: sidebar gọn trên desktop (thu nhỏ được khi tập), bottom nav trên mobile.

## 4. Component quan trọng nhất: `<PianoKeyboard>`
- SVG, co giãn theo chiều ngang; 61 (C2–C7) / 76 (E1–G7) / 88 (A0–C8) phím tùy settings; mobile cho cuộn ngang.
- Props: `range: { low: number; high: number }`, `activeNotes`, `correctNotes`, `wrongNotes`, `hintNotes` (Set<number> hoặc number[] MIDI), `showNoteNames`, `showDegrees` (+ `keyTonic` để tính bậc), `onKeyDown?/onKeyUp?` (click/touch để bấm thử).
- Hiệu năng: memo từng phím, chỉ phím đổi trạng thái mới re-render; chịu được 20+ event/giây không lag.
- Trạng thái: đang bấm (active), đúng, sai, gợi ý; đánh dấu C giữa (C4).

## 5. `<ChordDisplay>` & `<ChordProView>`
- ChordDisplay: tên hợp âm cỡ Display (vd **E♭**), dòng phụ "đảo 1", "bậc 4 của B♭". Hỗ trợ ký hiệu ♭ ♯ đúng font.
- ChordProView: hợp âm nằm trên đúng âm tiết; chế độ hiện bậc (1–5–6–4) thay tên hợp âm; nút +1/−1 tone, "tone của bạn".

## 6. Phản hồi & chuyển động
- Phản hồi đúng/sai hiển thị **< 50 ms** sau khi chấm (chấm < 30 ms sau phím cuối của hợp âm).
- Animation ≤ 150 ms, không chặn câu hỏi tiếp theo; tôn trọng `prefers-reduced-motion`.
- Âm thanh phản hồi tùy chọn (tắt mặc định để không lẫn với tiếng đàn).

## 7. Phím tắt toàn app
| Phím | Hành động |
|---|---|
| Space | Phát lại (câu hỏi / cadence) |
| 1–7 | Trả lời bậc (Nghe bậc), chọn đáp án (Đố vòng) |
| Enter | Tiếp / bắt đầu |
| Esc | Dừng / thoát phiên |
| H | Gợi ý |
| Z / X | Hạ / nâng quãng tám bàn phím máy tính (fallback) |
| A S D F G H J K L ; và W E T Y U O P | Fallback bàn phím máy tính → phím trắng/đen (chỉ khi bật fallback) |
Hiện `<KeyboardShortcutHint>` nhỏ ở góc màn hình tập.

## 8. Contract của từng màn hình
Page chỉ import từ `src/features/*/contract.ts` + hook tương ứng, `src/io` (useMidiInput) và `src/content`:
- Chord Drill → `src/features/chordDrill/contract.ts`, hook `useChordDrill`
- Nghe bậc → `src/features/earDegree/contract.ts`, hook `useEarDegree`
- Đố vòng → `src/features/progressionQuiz/contract.ts` (S4)
- Kho bài → `src/features/songs/contract.ts` (S4)
- Metronome/Điệu đệm → `src/features/rhythm/contract.ts` (S5)
- Nhật ký / Trang chủ → `src/features/practiceLog/contract.ts` (S5)
- Kiểm tra thiết bị → `src/io/index.ts` (`useMidiInput`, `audio`)
Contract sẽ có sau khi feature-dev xong T-051/T-052; trước đó AG-Designer chỉ làm design system + component thuần (PianoKeyboard, ChordDisplay) với props như trên.
