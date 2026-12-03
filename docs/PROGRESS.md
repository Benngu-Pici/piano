# PROGRESS — nhật ký tiến độ

## 2026-12-03 — S0
- Scaffold Vite 6 + React 18 + TS strict + Tailwind v4 + ESLint 9 + Prettier + Vitest 3 + Playwright. `npm run verify` pass.
- Tạo 5 subagent: music-engine, midi-audio, feature-dev, content-curator, qa-reviewer.
- Tạo docs/*, UI_BRIEF, AG_DESIGNER, AG_TESTER.
- agy 1.5.22 có sẵn.
- Rủi ro: agy không in stdout khi gọi từ subprocess → mọi job ghi ra .result.md.

## 2026-12-03 — S1 (xong)
- music-engine T-010..T-012 (81 → 121 test, coverage 100% stmt / 95% branch). BUG-004 (C9) fixed.
- midi-audio T-020..T-023 (bus, chord capture, keyboard fallback, smplr, metronome, DeviceCheck). BUG-001 (pedal gộp nốt) + BUG-002 fixed. Chế độ sustain: 'group' (mặc định), 'bass', 'all'.
- content-curator T-040, T-041 (17 vòng, 9 tuần, 5 điệu, 3 bài lời mẫu, ~430 chuỗi). BUG-003 fixed.
- qa-reviewer T-090: verify pass, Playwright smoke, 44 test hồi quy, 4 bug (đã đóng cả 4).
- AG JOB-001 (T-030): design system "Night Studio" (Plus Jakarta Sans + Be Vietnam Pro), 12 component, PianoKeyboard SVG, ChordDisplay, gallery. Lần 1 lỗi do ag.ps1 thiếu BOM (PowerShell 5.1) — đã sửa. Merge ag/ui → main.
- Rủi ro: chưa test MIDI thật; sample piano cần mạng lần đầu.
- Tiếp: feature-dev F1/F2 (đang chạy) → T-053 router → JOB-002 style trang Drill/Ear/Device.

## 2026-12-03 — S2 (MVP F1 + F2 xong)
- feature-dev T-050..T-052, T-054: Dexie (attempts/sessions/practiceLog/settings/songs), settings store, F1 Chord Drill (chấm theo câu, đúng ngay lần đầu mới tính), F2 Nghe bậc (cadence khi đổi tone, trả lời 1–7 hoặc MIDI).
- claude T-053: router + AppShell; DeviceCheck nối settings store.
- AG JOB-002 (T-031): AppShell, HomePage, ChordDrillPage, EarDegreePage, DeviceCheckPage. Lần 1 hết 30 phút trước khi commit → chạy lại prompt ngắn → done.
- QA T-091, T-092: Playwright 21 pass; độ trễ bấm phím → hiện kết quả ~2 ms. BUG-005..008 fixed; BUG-009..013 (a11y/phím tắt/chữ hard-code) → JOB-003.
- verify: 290 unit test, build OK.
- Rủi ro: chưa test MIDI thật (cần người dùng cắm đàn — T-061).
- JOB-003 (T-032): BUG-009..013 fixed (phím tắt bỏ qua phần tử tương tác, legend, piano không còn là tab stop, bỏ chữ hard-code, sidebar full height). Lần 1 agy thoát vì còn tác vụ nền → chạy lại prompt ngắn, cấm tiến trình nền → done. E2E cập nhật: 22/22 pass. 13/13 bug đã đóng.
- Bài học agy: job dài nên dặn "không chạy dev server/tiến trình nền" ngay trong job file.

## 2026-12-03 — S4 (F3 Đố vòng + F4 Kho bài xong)
- D-006: Antigravity hết quota giữa JOB-004 → thu hồi ChordProView, thay bằng subagent ui-designer (skill ui-ux-pro-max).
- music-engine: bộ hợp âm mở rộng (7(b9), m(maj7), 6/9…), phát hiện tone bài, nhãn bậc/La Mã; lỗi ChordPro tách cảnh báo/lỗi chặn.
- feature-dev T-070, T-071: F3 Đố vòng (chọn đáp án hoặc đàn lại), F4 Kho bài (CRUD Dexie v2 + migration, ±1 tone, "tone của bạn", hiện bậc).
- ui-designer T-033: trang /quiz, /songs, /songs/:id, ChordProView.
- QA T-093: BUG-014..018 mở và đóng hết (bàn phím fallback tạm tắt ở trang bài, nhãn ô theo chế độ, hỏi trước khi bỏ nháp, badge lệch tone khớp ô chọn, cảnh báo vàng / lỗi đỏ).
- verify: 410 unit test, build OK; Playwright 41/41.
- Còn treo: T-061 test MIDI thật (chờ người dùng).
- Tiếp: S5 — F5 metronome/điệu đệm, F6 nhật ký + lộ trình, trang Cài đặt, PWA.

## 2026-12-04 — Luyện tập theo giáo án

- T-101: Màn Đàn lại giai điệu dùng 8 cấp của engine, nghe lại thường/chậm, chấm từng câu và lưu phiên. Cấp của buổi luyện tiếp theo dựa trên hai buổi gần nhất ở cùng cấp.
- T-102, T-104: Buổi tập hôm nay có ba chế độ, đồng hồ từng khối, chuỗi ngày và đếm ngược. Kiểm tra tuần dùng số câu của giáo án, lưu kết quả từng phần và vẽ tiến bộ theo tuần.
- T-105, T-106: Trợ lý gỡ bài có sáu bước, drone, tap tempo, metronome, đổi tone và lưu vòng hợp âm. Bộ chọn nguồn vào xuất hiện trên máy tính và điện thoại. Trang Thiết bị có đo nhiễu và chỉnh dây micro.
- T-108: Đã nối đăng nhập bằng liên kết email và đồng bộ tiến độ. Còn cần chạy migration, cấu hình project Supabase và thử qua hai thiết bị thật. Xem [hướng dẫn Supabase](SUPABASE.md).
- Kiểm thử cục bộ: 574 test Vitest và 46 test Playwright trên Chrome qua. Còn chờ kiểm thử MIDI và micro trên đàn thật.

## 2026-12-04 — S5 (giáo án tới Tết, đa thiết bị, góp ý giáo viên)
- Giáo án docs/CURRICULUM.md: 4 giai đoạn, buổi 40'/30'/không đàn 20', kiểm tra Chủ nhật, thi 6/2/2027.
- T-100 micro (piano cơ/organ): YIN pitch, chroma chấm hợp âm, hiệu chỉnh dây/nhiễu. T-106 chọn nguồn vào; T-103 Leitner + lên/lùi cấp (DB v3).
- T-109 PWA + GitHub Pages: https://benngu-pici.github.io/piano/ (repo public Benngu-Pici/piano; lịch sử commit đổi sang email noreply).
- Codex làm thay khi Claude hết quota: trang Today/Melody/Checkpoint/Protocol/Settings/Lessons, đồng bộ Supabase (chưa bật — chờ người dùng tạo project, docs/SUPABASE.md).
- Góp ý giáo viên (6 điểm) → T-120..T-127: giọng thứ (La Mã thứ, cadence i–iv–V7–i, 9 vòng thứ, nghe bậc thứ tự nhiên/hòa âm, m6h), nối hợp âm (chấm mượt + gợi ý thế bấm), velocity/pedal (cân bằng tay, trầm đục, pedal nhòe), tiết tấu r1–r5, tuần 1–2 chỉ 6 tone dễ, giáo trình 10 bài mới + bản nhạc SVG đầy đủ.
- BUG-019 (tách tay khi chấm nối hợp âm) fixed.
- verify: 726 unit test, build OK; Playwright 47/47.
- Còn: test thật trên MIDI + piano cơ qua micro (T-061); bật Supabase.
