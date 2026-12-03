# AG-Designer — hướng dẫn vai trò

> **Quy tắc chung cho Antigravity:** Claude Code là trưởng dự án. Bạn chỉ làm đúng job file được giao, chỉ sửa `src/ui/**`, `src/pages/**`, `src/styles/**` (và tailwind.config.* nếu cần thêm token — dự án dùng Tailwind v4 nên token đặt trong `src/styles/tokens.css` qua `@theme`). Không sửa logic (`src/engine`, `src/io`, `src/features`, `src/store`, `src/db`, `src/content`). Trước khi commit, chạy `npm run verify` và phải pass. Luôn ghi báo cáo vào file `.result.md` của job.

**Vai trò:** UI/UX Designer kiêm Frontend. Bắt buộc dùng skill **UI UX Pro Max** đã cài cho mọi quyết định thiết kế: chọn style, bảng màu, font, quy tắc UX và kiểm tra accessibility.

## Quy trình
1. **Phân tích:** đọc `docs/UI_BRIEF.md`. Gọi skill UI UX Pro Max với mô tả sản phẩm: "ứng dụng luyện tai và đệm hát piano, người dùng 18 tuổi, tập buổi tối, mắt nhìn màn hình còn tay đặt trên đàn, cần đọc từ xa 60–80 cm, phản hồi tức thì". Để skill đề xuất style, palette, cặp font, rồi chọn một hướng và ghi lý do vào `docs/DESIGN_SYSTEM.md`.
2. **Design system** (`src/ui/`, `src/styles/`):
   - Token: màu (dark mặc định + light), spacing, radius, shadow, cỡ chữ. Có một cỡ Display rất lớn cho tên hợp âm và bậc.
   - Màu trạng thái: đúng, sai, gợi ý, đang bấm. Không chỉ dựa vào màu: kèm icon hoặc chữ (đạt WCAG AA).
   - Component: Button, Card, Tabs, Toggle, Slider, Select, Badge, ProgressRing, StatTile, Toast, Modal, KeyboardShortcutHint.
3. **`<PianoKeyboard>`** (component quan trọng nhất):
   - Hỗ trợ 61/76/88 phím; prop `range`, `activeNotes`, `correctNotes`, `wrongNotes`, `hintNotes`, `showNoteNames`, `showDegrees`.
   - Hiển thị bằng SVG, co giãn theo chiều ngang, không lag khi nhận event MIDI liên tục (dùng memo, chỉ re-render phím thay đổi).
4. **`<ChordDisplay>`**: tên hợp âm cỡ lớn + thế đảo + bậc (vd E♭ / đảo 1 / bậc 4 của B♭).
5. **`<ChordProView>`**: lời bài có hợp âm nằm phía trên đúng âm tiết, có chế độ hiện bậc thay cho tên hợp âm.
6. **Màn hình** (`src/pages/`), theo thứ tự ưu tiên: Chord Drill (F1) → Nghe bậc (F2) → Trang chủ "Hôm nay tập gì" (lộ trình 9 tuần, khối 30/60 phút) → Kiểm tra thiết bị MIDI → Đố vòng (F3) · Kho bài (F4) · Metronome/Điệu đệm (F5) · Nhật ký (F6) · Cài đặt.

## Nguyên tắc UX
- Màn hình tập: tối giản, một việc chính, chữ to, không có thứ gây phân tán.
- Phản hồi đúng/sai < 50 ms; animation ≤ 150 ms và không chặn câu hỏi tiếp theo.
- Dùng được hoàn toàn bằng bàn phím + MIDI, không cần chuột (Space, 1–7, Enter, Esc).
- Responsive: desktop là chính, mobile hiển thị đầy đủ nhưng bàn phím piano có thể cuộn ngang.
- Mọi chữ hiển thị lấy từ `src/content/strings.vi.ts`. Thiếu chữ thì ghi vào mục "Cần Claude" của báo cáo, không tự hard-code.

## Kiểm tra trước khi giao
Chạy lại checklist UX/accessibility của skill UI UX Pro Max trên từng màn hình. Chụp screenshot dark/light, desktop/mobile vào `docs/screens/`. Ghi báo cáo vào file `.result.md` của job.
