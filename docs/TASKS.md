# TASKS — bảng công việc (Claude giao việc)

Owner hợp lệ: claude, music-engine, midi-audio, feature-dev, content-curator, qa-reviewer, ui-designer (thay AG-Designer/AG-Tester từ 2026-12-03, D-006).
Trạng thái: todo · in-progress · review · done · blocked

## S0 — Khởi tạo
| ID | Task | Owner | Phụ thuộc | Trạng thái | Job AG | Ghi chú |
|----|------|-------|-----------|------------|--------|---------|
| T-001 | Scaffold Vite + React 18 + TS strict + Tailwind v4 + ESLint/Prettier + Vitest + Playwright | claude | – | done | | `npm run verify` pass |
| T-002 | 5 subagent trong .claude/agents | claude | – | done | | |
| T-003 | docs/* (TASKS, PROGRESS, DECISIONS, BUGS, UI_BRIEF, AG_DESIGNER, AG_TESTER) | claude | – | done | | |
| T-004 | Worktree ../pianoear-ag (ag/ui) + scripts/ag.ps1, ag.sh | claude | T-001 | done | | |
| T-005 | Kiểm tra agy + skill UI UX Pro Max | claude | – | done | PING2 | skill chép từ Vietverse vào ../pianoear-ag/.agents/skills (git-ignored) |

## S1 — Engine + MIDI/Audio + Content + Design system
| ID | Task | Owner | Phụ thuộc | Trạng thái | Job AG | Ghi chú |
|----|------|-------|-----------|------------|--------|---------|
| T-010 | identifyChord (đảo, slash, voicing rải nhiều quãng 8) + chordToMidi + matchesTarget | music-engine | T-001 | done | | |
| T-011 | transpose ChordPro, toDegree/toRoman | music-engine | T-001 | done | | |
| T-012 | progressionInKey, randomKey, scaleDegreeOf, prettyNote (ưu tiên giáng) | music-engine | T-001 | done | | coverage 100% stmt, 95% branch; 81 tests |
| T-020 | midiInput + useMidiInput (reconnect, sustain, held notes, subscribe bus) | midi-audio | T-001 | done | | |
| T-021 | chordCapture 120 ms + pedal; keyboardFallback | midi-audio | T-020 | done | | |
| T-022 | audio.ts (smplr): playChord, playSequence, playCadence; metronome AudioContext-time | midi-audio | T-001 | done | | |
| T-023 | DeviceCheck thô + docs/QA_MANUAL.md | midi-audio | T-020 | done | | |
| T-040 | schemas zod + progressions + roadmap + patterns + songs (lời giả) + strings.vi | content-curator | T-001 | done | | |
| T-041 | Thêm hậu tố "M" (trưởng trên bậc 2/3/6, vd "3M" = E trong C) vào DEGREE_REGEX + test cross-check exampleInC == progressionInKey | content-curator | T-012 | done | | yêu cầu từ music-engine; quy ước: số trơn = hợp âm diatonic |
| T-030 | Design system + PianoKeyboard + ChordDisplay | AG-Designer | T-001 | done | JOB-001 | |
| T-090 | QA S1: verify + review engine/io/content | qa-reviewer | T-010..T-040 | done | | |

## S2 — F1 + F2 end-to-end (MVP)
| ID | Task | Owner | Phụ thuộc | Trạng thái | Job AG | Ghi chú |
|----|------|-------|-----------|------------|--------|---------|
| T-050 | Dexie db + settings store (Zustand) | feature-dev | T-001 | done | | |
| T-051 | F1 useChordDrill + contract + màn hình thô | feature-dev | T-010, T-021, T-040, T-050 | done | | |
| T-052 | F2 useEarDegree + contract + màn hình thô | feature-dev | T-012, T-022, T-040, T-050 | done | | |
| T-053 | Router + app shell (routes, phím tắt toàn app) | claude | T-051, T-052 | done | | |
| T-031 | Style trang Chord Drill + Nghe bậc + Kiểm tra thiết bị | AG-Designer | T-030, T-051, T-052 | done | JOB-002 | |
| T-091 | QA S2: E2E smoke mọi route, fallback bàn phím | qa-reviewer | T-053 | done | | |

## S3 — Kiểm thử MVP với MIDI thật
| ID | Task | Owner | Phụ thuộc | Trạng thái | Job AG | Ghi chú |
|----|------|-------|-----------|------------|--------|---------|
| T-060 | Vòng test trình duyệt MVP | AG-Tester | T-031 | todo | JOB-003 | |
| T-061 | Test tay với MIDI thật theo QA_MANUAL | người dùng | T-031 | todo | | cần cắm đàn |
| T-054 | Chấm điểm theo câu, BUG-007, BUG-008 | feature-dev | T-051 | done | | |
| T-092 | E2E cho trang đã style + review src/pages | qa-reviewer | T-031 | done | | BUG-009..013 |
| T-032 | Sửa BUG-009..013, nối TODO_PAGE_STRINGS, sidebar full height | AG-Designer | T-092, T-044 | done | JOB-003 | |

## S4 — F3 Đố vòng + F4 Kho bài
| ID | Task | Owner | Phụ thuộc | Trạng thái | Job AG | Ghi chú |
|----|------|-------|-----------|------------|--------|---------|
| T-013 | parseChordPro (dòng → đoạn hợp âm + lời, directive, lỗi theo dòng), voicing vòng hòa âm | music-engine | T-011 | done | | |
| T-070 | F3 useProgressionQuiz + contract + raw (chọn đáp án / đàn lại) | feature-dev | T-012, T-022 | done | | |
| T-071 | F4 useSongs/useSongView + contract + raw (CRUD Dexie, +1/−1, tone của bạn, hiện bậc) | feature-dev | T-013 | done | | |
| T-072 | Route /quiz, /songs, /songs/:id | claude | T-070, T-071 | todo | | |
| T-033 | ChordProView (xong, thu hồi JOB-004) + trang Đố vòng + Kho bài | ui-designer | T-070, T-071 | in-progress | JOB-004 | |
| T-093 | QA S4 | qa-reviewer | T-072 | todo | | |
| T-061 | Test tay với MIDI thật (S3) | người dùng | – | todo | | hoãn: chưa cắm đàn |
