# PianoEar — Project brief

Web tự học piano để **cảm âm** và **đệm hát**. Giao diện tiếng Việt, desktop là chính (Chrome/Edge Windows), responsive mobile.

## Người dùng
- Học piano 5 năm hồi nhỏ, nhạc lý vững, bắt tone nhanh. **Yếu nhất: chưa gọi được tên hợp âm và vòng hòa âm khi nghe.**
- Ngày thường tập với MIDI controller 76/88 phím cắm laptop, 30–60 phút/buổi. Cuối tuần đàn cơ.
- Mục tiêu: đệm hát ballad/V-pop 8-9x trước Tết 2027 (~6/2/2027).

## Tính năng
| # | Tính năng | Mô tả | MVP |
|---|---|---|---|
| F1 | Chord Drill 12 tone | Hiện tên hợp âm ("E♭ – đảo 1", "Am7"), người dùng bấm trên MIDI, chấm đúng/sai, đo thời gian phản xạ. Chọn tone, loại hợp âm (major, minor, 7, maj7, m7, sus4, add9), thế đảo | ✅ |
| F2 | Nghe bậc | Phát I–IV–V–I định tone, rồi 1 nốt ngẫu nhiên (sau đó nốt bass / hợp âm). Trả lời phím 1–7 hoặc bấm nốt trên MIDI. Tone đổi ngẫu nhiên | ✅ |
| F3 | Đố vòng hòa âm | Phát vòng 4 hợp âm từ kho, tone ngẫu nhiên; chọn đáp án hoặc đàn lại | |
| F4 | Kho bài + đổi tone | ChordPro (`[C]Lời [G]bài`), +1/−1, "tone của bạn", hiển thị theo bậc | |
| F5 | Metronome + điệu đệm | Ballad rải, pop móc nhịp, slow rock 12/8; lưới tay trái/phải, phát kèm nhịp | |
| F6 | Nhật ký + lộ trình 9 tuần | Phút tập/ngày, chuỗi ngày, điểm từng bài, checklist mốc | |

## Stack (cố định)
Vite + React 18 + TS strict · @tonaljs/tonal (bọc trong src/engine) · smplr · Web MIDI API + fallback bàn phím · Zustand · Dexie · React Router · Vitest · Playwright · ESLint + Prettier · Tailwind CSS v4.

## Kho vòng hòa âm (ví dụ tone C)
| Vòng | Ví dụ C |
|---|---|
| 1–5–6–4 | C G Am F |
| 6–4–1–5 | Am F C G |
| 1–6–4–5 | C Am F G |
| Canon 1–5–6–3–4–1–4–5 | C G Am Em F C F G |
| Bass chạy xuống | C G/B Am Am/G F C/E Dm G |
| 4–5–3–6 | F G Em Am |
| 2–5–1 | Dm7 G7 Cmaj7 |
| III7 → 6 | E7 Am |
| 4–4m–1 | F Fm C |
| 1–1/7–4 | C C7 F |

## Lộ trình 9 tuần (7/12/2026 → 6/2/2027)
T1 gam và hợp âm đảo 12 tone · T2 vòng 1–5–6–4 + điệu ballad rải · T3 cảm âm bậc bass, vòng 6–4–1–5, Canon · T4 bass chạy xuống, sus4/add9/maj7 · T5 đổi tone, pop móc nhịp, slow rock · T6 III7, IV–iv–I, I–I7–IV · T7 dạo đầu/kết bài, nâng tone · T8 hoàn thiện 6–8 bài · T9 diễn thử.

## Quy tắc chất lượng
- TS strict, không `any`. Mỗi commit pass `npm run verify`. Commit nhỏ `T-010: ...`.
- Không chép lời bài hát có bản quyền.
- Độ trễ bấm phím → chấm điểm < 30 ms. Không re-render toàn app mỗi MIDI event.
- Không bao giờ để main build lỗi.
