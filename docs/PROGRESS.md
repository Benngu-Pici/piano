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
