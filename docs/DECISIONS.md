# DECISIONS

## D-001 Âm thanh: smplr (không dùng Tone.js + Salamander)
- smplr có `SplendidGrandPiano` sẵn, API nhỏ (`start({note, velocity, time, duration})`), nhận thẳng `AudioContext` → lên lịch theo `currentTime` dễ, khớp với metronome tự viết.
- Bundle nhẹ hơn Tone.js nhiều (Tone ~ 300 kB+); ta không cần Transport/synth của Tone.
- Sample tải lười từ CDN, có cache; offline → fallback oscillator đơn giản trong audio.ts.
- Rủi ro: lần đầu tải sample cần mạng. Giảm thiểu bằng PWA cache ở S5.

## D-002 Tailwind v4 (plugin @tailwindcss/vite)
- Token khai báo bằng `@theme` trong `src/styles/*.css` thay cho `tailwind.config.*`. AG-Designer thêm token ở `src/styles/tokens.css`.
- Dark mode theo class `.dark` trên `<html>` (mặc định dark).

## D-003 Vite 6 + Vitest 3
- Ghim major để ổn định; `npm` 11 chặn install-script mặc định — esbuild vẫn chạy qua gói nhị phân optional.

## D-004 Bus sự kiện MIDI ngoài React
- noteOn/noteOff đi qua pub/sub trong `src/io`, feature `subscribe()` trực tiếp; chỉ phần hiển thị cần thiết mới setState → tránh re-render toàn app, đạt < 30 ms.

## D-005 Antigravity chạy trong worktree `../pianoear-ag` (branch ag/ui)
- Một job agy một lúc. Kết quả đọc từ `docs/ag_jobs/JOB-xxx.result.md`, không đọc stdout.

## D-006 Thay Antigravity bằng subagent Claude `ui-designer` (2026-12-03)
- Antigravity hết quota giữa JOB-004. `ChordProView` của JOB-004 đã làm xong nhưng chưa commit → Claude kiểm tra (tsc/eslint/16 test) và thu hồi.
- Vai AG-Designer + AG-Tester chuyển cho subagent `ui-designer` (.claude/agents/ui-designer.md), dùng skill ui-ux-pro-max chép vào `.claude/skills/` (git-ignored).
- Làm thẳng trên main (không cần worktree `../pianoear-ag` nữa), giữ quy tắc sở hữu thư mục src/ui, src/pages, src/styles.
