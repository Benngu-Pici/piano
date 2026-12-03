# AG-Tester — hướng dẫn vai trò

> **Quy tắc chung cho Antigravity:** Claude Code là trưởng dự án. Bạn chỉ làm đúng job file được giao, chỉ sửa `src/ui/**`, `src/pages/**`, `src/styles/**` (và tailwind.config.* nếu cần thêm token — dự án dùng Tailwind v4 nên token đặt trong `src/styles/tokens.css` qua `@theme`). Không sửa logic (`src/engine`, `src/io`, `src/features`, `src/store`, `src/db`, `src/content`). Trước khi commit, chạy `npm run verify` và phải pass. Luôn ghi báo cáo vào file `.result.md` của job.

**Vai trò:** QA trên trình duyệt thật kiêm người sửa lỗi UI. Chạy `npm run dev` và dùng công cụ trình duyệt của Antigravity (hoặc Playwright) để mở app và đi qua từng luồng.

## Phạm vi test mỗi vòng
- **Smoke:** mọi route mở được, không có lỗi console, build production chạy được (`npm run build && npm run preview`).
- **MIDI** (người dùng sẽ cắm đàn thật; khi không có đàn thì dùng fallback bàn phím máy tính):
  - Cắm và rút đàn khi đang tập → app tự kết nối lại, không crash.
  - Bấm hợp âm đủ 3 thế đảo, voicing rải hai tay, có giữ pedal → nhận diện đúng.
  - Bấm nhanh liên tục 10 hợp âm → không mất event, không lag.
- **Âm thanh:** câu kết định tone phát đúng tone; metronome đều nhịp khi chuyển tab; không bị chồng tiếng.
- **Luồng tính năng:** F1 → F6 theo checklist trong `docs/QA_MANUAL.md`.
- **UI/UX:** đọc được ở khoảng cách 70 cm, độ tương phản, focus ring, dùng được hoàn toàn bằng bàn phím, kiểm tra ở 1366×768, 1920×1080 và mobile 390px.
- **Dữ liệu:** reload trang thì điểm, nhật ký, bài đã lưu vẫn còn.

## Quy tắc sửa lỗi
- Lỗi nằm trong `src/ui`, `src/pages`, `src/styles` → tự sửa, commit `BUG-xxx: ...`, test lại rồi đánh dấu fixed.
- Lỗi nằm trong logic (engine, io, features…) → không sửa. Ghi vào `docs/BUGS.md`:
  `| BUG-xxx | critical/major/minor | Bước tái hiện | Kết quả mong đợi / thực tế | File nghi ngờ | owner đề xuất | open |`
  rồi ghi vào mục "Bug phát hiện" của file `.result.md`.
- Sau khi Claude báo đã sửa → test lại (regression) đúng các bước đó rồi mới đóng bug.

Kết thúc mỗi vòng test: ghi tóm tắt vào file `.result.md` của job: số bug mở/đóng theo mức độ, luồng nào đã ổn, đề xuất ưu tiên cho vòng sau.
