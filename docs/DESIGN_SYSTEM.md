# PianoEar — Design System

> Tài liệu chuẩn hóa phong cách, bảng màu, typography, spacing, motion và quy tắc accessibility cho **PianoEar** (JOB-001 / T-030). Mọi quyết định được tổng hợp từ skill **UI UX Pro Max** kết hợp với bối cảnh thực tế trong `docs/UI_BRIEF.md`.

---

## 1. Bối cảnh & Yêu cầu thiết kế

- **Người dùng:** 18 tuổi, có nền tảng piano 5 năm, mục tiêu đệm hát ballad/V-pop và cảm âm vòng hòa âm trước Tết 2027.
- **Điều kiện sử dụng chính:** Tập **buổi tối** trong phòng trọ 30–60 phút, **hai tay đặt trên MIDI controller 76/88 phím**, mắt nhìn màn hình laptop cách **60–80 cm**.
- **Yêu cầu cốt lõi:**
  1. **Đọc rõ từ xa (60–80 cm):** Tên hợp âm/bậc cỡ Display `≥ 96px` trên desktop (AAA), phụ đề thế đảo/bậc `≥ 28px`, thân chữ `≥ 18px`.
  2. **Dark mode mặc định, Light mode đầy đủ:** Ánh sáng dịu mắt khi tập tối (không chói, không nền trắng gắt), tương phản chữ đạt chuẩn WCAG AA (`≥ 4.5:1`) và AAA (`≥ 7:1`) cho phần tử trọng tâm.
  3. **Không dựa vào màu đơn thuần:** Mọi trạng thái (`đúng`, `sai`, `gợi ý`, `đang bấm`) luôn đi kèm biểu tượng vector hoặc nhãn chữ rõ ràng (`✓`, `✗`, `Gợi ý`, `Đang bấm`).
  4. **Phản hồi tức thì, không gây nhiễu:** Animation `≤ 150ms`, không khóa luồng câu hỏi tiếp theo, tôn trọng `prefers-reduced-motion`.
  5. **Điều khiển hoàn toàn không cần chuột:** Mọi component hỗ trợ bàn phím + focus ring rõ ràng; hiển thị phím tắt bằng `<KeyboardShortcutHint>`.

---

## 2. Kết quả tư vấn từ UI UX Pro Max & Lý do lựa chọn

Các truy vấn đã chạy với `ui-ux-pro-max/scripts/search.py`:
- `--design-system "music piano ear training dark mode minimal focus studio" --variance 3 --motion 2 --density 4`
- `--domain style "dark mode studio audio minimal"`
- `--domain color "music learning studio dark"`
- `--domain typography "modern clean geometric readable"` & `--domain google-fonts "vietnam jakarta inter grotesk"` / `"monospace jetbrains"`
- `--domain ux "keyboard focus modal"` & `"reduced motion color blind indicator"`
- `--domain react "rerender memo list"` & `--stack html-tailwind "dark mode contrast"`

### 2.1. Phong cách: **Minimalism & Swiss Style + Night Studio Dark**
- **Đề xuất từ skill:** `Minimalism & Swiss Style` (độ biến thiên thấp `3/10`, bố cục cân đối, phân cấp typographic mạnh, chi phí render thấp) kết hợp đặc tính dịu mắt ban đêm của `Dark Mode (OLED)` (nền tối sâu, viền mảnh rõ nét, điểm nhấn màu có kiểm soát).
- **Lý do chọn:** Trong giờ tập 30–60 phút, màn hình đóng vai trò như một **bảng nhạc kỹ thuật số** — mọi yếu tố trang trí thừa (gradient sặc sỡ, glassmorphism nặng, bóng đổ dày) đều làm rối mắt khi nhìn từ xa 60–80 cm và tốn tài nguyên render khi MIDI gửi 20+ event/giây.

### 2.2. Bảng màu: **Studio Violet + Acoustic Night Slate (Dark) / Warm Paper (Light)**
- **Nguồn gốc từ skill:** Bảng màu `Music Creation & Beat Maker` (`#7C3AED` Studio Purple, `#22C55E` Waveform Green, `#0F172A` Deep Slate, `#192134` Card) được tinh chỉnh tương phản độc lập cho cả hai chế độ sáng/tối.
- **Chống anti-pattern:** Tránh nền trắng tinh `#FFFFFF` toàn màn hình ở Light mode (chọn nền giấy nhạc ấm `#F6F5F1` kết hợp thẻ `#FFFFFF` có viền `#D8D4C9` để tách lớp rõ mà không lóa mắt).
- **Tách biệt 4 màu trạng thái âm nhạc** để nhìn thoáng qua 60–80 cm không bao giờ nhầm:
  - **Đang bấm (Active):** Cyan / Sky (`#38BDF8` dark · `#0284C7` light) — phản hồi phím MIDI tức thì.
  - **Đúng (Correct):** Waveform Green (`#22C55E` dark · `#16A34A` light) + icon `✓`.
  - **Sai (Wrong):** Studio Red (`#EF4444` dark · `#DC2626` light) + icon `✗`.
  - **Gợi ý (Hint):** Stage Amber (`#F59E0B` dark · `#D97706` light) + icon đèn/dấu gợi ý.

### 2.3. Cặp Font: **Plus Jakarta Sans + Be Vietnam Pro + JetBrains Mono**
- **Lý do điều chỉnh từ đề xuất gốc:** Gợi ý mặc định của `--design-system` là `Righteous + Poppins` cho âm nhạc giải trí, nhưng `Righteous` không hỗ trợ đầy đủ dấu tiếng Việt và khó đọc ký hiệu hợp âm phức tạp (`E♭maj7`, `F♯m7♭5`) ở cỡ 120px.
- **Lựa chọn đã xác minh qua `google-fonts.csv` (đều có subset `vietnamese`):**
  1. **Display & Heading — `Plus Jakarta Sans`** (weights 500–800): Hình khối hiện đại, tỷ lệ chữ rộng, đọc cực rõ ở cỡ 96–128px; kết hợp fallback `'Segoe UI Symbol', 'Noto Sans Symbols 2'` để ký hiệu `♭` `♯` luôn sắc nét.
  2. **Body & UI — `Be Vietnam Pro`** (weights 400–700): Thiết kế chuyên biệt cho dấu thanh tiếng Việt, giữ độ thoáng và độ rõ cao ở cỡ 18px trên màn hình laptop.
  3. **Monospace — `JetBrains Mono`** (weights 500–700): Dùng cho phím tắt (`Space`, `1–7`), số BPM, độ trễ (ms) và nhãn nốt/bậc cố định độ rộng (`tabular-nums`).

---

## 3. Design Tokens (`src/styles/tokens.css`)

Tất cả token được định nghĩa qua CSS custom properties (chuyển đổi theo `.dark` trên `<html>`, mặc định là Dark) và map trực tiếp vào Tailwind v4 `@theme`.

### 3.1. Màu bề mặt & Chữ

| Token CSS | Utility Tailwind | Dark (`.dark`, mặc định) | Light | Tương phản tối thiểu |
|---|---|---|---|---|
| `--color-bg` | `bg-bg` | `#0B1120` | `#F6F5F1` | Nền trang |
| `--color-surface` | `bg-surface` | `#131C31` | `#FFFFFF` | Thẻ / panel |
| `--color-surface-elevated` | `bg-surface-elevated` | `#1B2742` | `#EFECE5` | Hover / modal |
| `--color-surface-muted` | `bg-surface-muted` | `#172038` | `#EAE7DF` | Well / track |
| `--color-fg` | `text-fg` | `#F8FAFC` | `#0F172A` | `> 15:1` (AAA) |
| `--color-fg-muted` | `text-fg-muted` | `#94A3B8` | `#475569` | `> 5.5:1` (AA+) |
| `--color-fg-subtle` | `text-fg-subtle` | `#64748B` | `#64748B` | Chỉ nhãn phụ/disabled |
| `--color-border` | `border-border` | `#24324D` | `#D8D4C9` | Viền tách lớp rõ cả 2 theme |
| `--color-border-strong` | `border-border-strong` | `#36496E` | `#B8B2A3` | Viền input / focus |

### 3.2. Màu thương hiệu & Trạng thái

| Nhóm | Token | Dark | Light | Ghi chú sử dụng |
|---|---|---|---|---|
| **Primary** | `--color-primary` | `#7C3AED` | `#6D28D9` | Nút chính (trên nền là `#FFFFFF`, contrast `≥ 5.7:1`) |
| | `--color-primary-hover` | `#6D28D9` | `#5B21B6` | Trạng thái hover |
| | `--color-primary-fg` | `#FFFFFF` | `#FFFFFF` | Chữ trên nút primary |
| | `--color-primary-text` | `#C4B5FD` | `#5B21B6` | Link / nhấn mạnh chữ (contrast `≥ 7:1`) |
| | `--color-primary-soft` | `rgba(124, 58, 237, 0.18)` | `#EDE9FE` | Nền badge / tab active |
| **Correct (Đúng)** | `--color-correct` | `#22C55E` | `#16A34A` | Phím đàn / icon / ring |
| | `--color-correct-fg` | `#052E16` | `#FFFFFF` | Chữ trên nền solid |
| | `--color-correct-text` | `#4ADE80` | `#15803D` | Chữ trên nền soft/surface |
| | `--color-correct-soft` | `rgba(34, 197, 94, 0.16)` | `#DCFCE7` | Nền hộp phản hồi |
| | `--color-correct-border` | `rgba(74, 222, 128, 0.45)` | `#86EFAC` | Viền hộp phản hồi |
| **Wrong (Sai)** | `--color-wrong` | `#EF4444` | `#DC2626` | Phím đàn / icon / ring |
| | `--color-wrong-fg` | `#FFFFFF` | `#FFFFFF` | Chữ trên nền solid |
| | `--color-wrong-text` | `#FCA5A5` | `#B91C1C` | Chữ trên nền soft/surface |
| | `--color-wrong-soft` | `rgba(239, 68, 68, 0.16)` | `#FEE2E2` | Nền hộp phản hồi |
| | `--color-wrong-border` | `rgba(248, 113, 113, 0.45)` | `#FCA5A5` | Viền hộp phản hồi |
| **Hint (Gợi ý)** | `--color-hint` | `#F59E0B` | `#D97706` | Phím đàn / icon / ring |
| | `--color-hint-fg` | `#1C1917` | `#FFFFFF` | Chữ trên nền solid |
| | `--color-hint-text` | `#FCD34D` | `#B45309` | Chữ trên nền soft/surface |
| | `--color-hint-soft` | `rgba(245, 158, 11, 0.18)` | `#FEF3C7` | Nền hộp gợi ý |
| | `--color-hint-border` | `rgba(251, 191, 36, 0.45)` | `#FCD34D` | Viền hộp gợi ý |
| **Active (Đang bấm)** | `--color-active` | `#38BDF8` | `#0284C7` | Phím đàn đang nhấn MIDI |
| | `--color-active-fg` | `#082F49` | `#FFFFFF` | Chữ trên nền solid |
| | `--color-active-text` | `#7DD3FC` | `#0369A1` | Chữ trên nền soft/surface |
| | `--color-active-soft` | `rgba(56, 189, 248, 0.16)` | `#E0F2FE` | Nền trạng thái đang bấm |
| | `--color-active-border` | `rgba(56, 189, 248, 0.45)` | `#7DD3FC` | Viền trạng thái đang bấm |
| **Piano keys** | `--color-key-white` | `#F1F5F9` | `#FFFFFF` | Phím trắng mặc định |
| | `--color-key-white-border` | `#94A3B8` | `#CBD5E1` | Viền phím trắng |
| | `--color-key-black` | `#0F172A` | `#1E293B` | Phím đen mặc định |
| | `--color-key-black-border` | `#334155` | `#0F172A` | Viền phím đen |
| | `--color-key-middle-c` | `#8B5CF6` | `#6D28D9` | Điểm đánh dấu C4 (C giữa) |

### 3.3. Typography Scale

| Token | Giá trị | Mục đích |
|---|---|---|
| `--font-display` | `'Plus Jakarta Sans', system-ui, 'Segoe UI', Roboto, 'Segoe UI Symbol', 'Noto Sans Symbols 2', sans-serif` (font hệ thống có dấu tiếng Việt đứng trước font ký hiệu — tránh vỡ dấu khi chưa tải được Google Fonts; `♭ ♯` vẫn rơi về font ký hiệu theo từng ký tự) | Tên hợp âm, bậc, tiêu đề lớn |
| `--font-sans` | `'Be Vietnam Pro', system-ui, 'Segoe UI', sans-serif` | Toàn bộ chữ UI tiếng Việt |
| `--font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` | Phím tắt, BPM, ms, ký hiệu MIDI |
| `--text-display` | `clamp(4.5rem, 8vw, 7.5rem)` (`72px` mobile → `120px` desktop, `≥ 96px` từ `1024px`) | `<ChordDisplay>` tên hợp âm/bậc |
| `--text-subtitle` | `clamp(1.375rem, 2.2vw, 1.875rem)` (`22px` → `30px`, `≥ 28px` desktop) | Phụ đề thế đảo / bậc của tone |
| `--text-heading` | `clamp(1.5rem, 2vw, 2rem)` (`24px` → `32px`) | Tiêu đề màn hình / section |
| `--text-body` | `1.125rem` (`18px`) | Thân chữ đọc từ xa 60–80 cm |
| `--text-sm` | `0.9375rem` (`15px`) | Nhãn phụ, nút vừa |
| `--text-xs` | `0.8125rem` (`13px`) | Badge nhỏ, hint phím tắt |

### 3.4. Spacing, Radius, Shadow & Motion

- **Spacing rhythm:** Bội số `4px` / `8px` (`--space-1: 0.25rem` đến `--space-16: 4rem`).
- **Radius:** `--radius-sm: 0.375rem` (6px), `--radius-md: 0.625rem` (10px), `--radius-lg: 1rem` (16px), `--radius-xl: 1.5rem` (24px), `--radius-full: 9999px`.
- **Shadow:** Tối giản, độ sâu vừa phải (`--shadow-sm`, `--shadow-md`, `--shadow-lg`), tách lớp chủ yếu bằng màu nền + viền 1px.
- **Motion:**
  - `--duration-instant: 80ms` (phím piano, phản hồi đúng/sai)
  - `--duration-fast: 120ms` (hover nút, toggle, tab)
  - `--duration-normal: 150ms` (modal, toast — tối đa `150ms` theo `UI_BRIEF.md`)
  - Khi `@media (prefers-reduced-motion: reduce)` bật: toàn bộ transition/animation giảm về `0.01ms`.

---

## 4. Danh mục Component (`src/ui/`)

Tất cả export qua `src/ui/index.ts`:
- **Primitives:** `Button`, `Card`, `Tabs`, `Toggle`, `Slider`, `Select`, `Badge`, `ProgressRing`, `StatTile`, `Toast`, `Modal`, `KeyboardShortcutHint`.
- **Domain UI:**
  - `PianoKeyboard` — SVG responsive (61 / 76 / 88 phím), `React.memo` cho từng phím `<PianoKey>`, đánh dấu C4, hỗ trợ 4 trạng thái (kèm ký hiệu `✓`/`✗`/`?` không chỉ dựa vào màu), cuộn ngang trên mobile, hỗ trợ click/touch thử phím.
  - `ChordDisplay` — hiển thị tên hợp âm đã định dạng `♭`/`♯` ở cỡ `display` (`≥ 96px` desktop), dòng phụ thế đảo & bậc, trạng thái `idle | correct | wrong | hint` kèm icon & nhãn văn bản.

---

## 5. Checklist UX & Accessibility (UI UX Pro Max)

- [x] Không dùng emoji làm icon hệ thống; toàn bộ icon là SVG nét đồng nhất (`strokeWidth=2`), icon trang trí có `aria-hidden="true"`.
- [x] Mọi điều khiển tương tác dùng phần tử semantic (`button`, `input[type="range"]`, `select`, `role="switch"`, `role="tablist"`, `role="dialog"`).
- [x] Focus ring (`focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`) rõ ràng ở cả Dark và Light mode.
- [x] Vùng chạm tối thiểu `≥ 44px` cho nút/điều khiển chính trên mobile.
- [x] Trạng thái đúng/sai/gợi ý/đang bấm luôn kèm ký hiệu hoặc chữ, không chỉ dựa vào màu.
- [x] Tôn trọng `prefers-reduced-motion`; animation `≤ 150ms`.
- [x] Chữ hiển thị tách biệt, nối đầy đủ vào `src/content/strings.vi.ts`.

---

## 6. Kiến trúc AppShell & Màn hình luyện tập (JOB-002 / T-031)

- **AppShell (`src/pages/AppShell.tsx`):**
  - Link skip-to-content (`#main-content`) hiện khi focus bằng bàn phím; `<main>` đặt `scroll-pt-16 scroll-pb-24` tránh sticky bar/bottom nav che vùng focus (WCAG 2.2 Focus Not Obscured).
  - Desktop (`≥ 768px`): sidebar cố định có nút thu gọn (`256px` ↔ `76px`), gồm 4 mục sẵn sàng (`/`, `/drill`, `/ear`, `/device`) và 5 mục sắp có ở trạng thái disabled rõ ràng; footer chứa chỉ báo MIDI gọn (`useMidiInput({ trackNotes: false })`) và nút đổi theme (`useSettings().toggleTheme`).
  - Mobile (`< 768px`): thanh trên gọn (logo, MIDI status, đổi theme) + bottom nav 4 mục tôn trọng `env(safe-area-inset-bottom)`, mỗi mục chạm `≥ 60px`.
- **Cô lập hiệu năng MIDI:** Mọi phần hiển thị `heldNotes` / `soundingNotes` đều tách thành component `React.memo` riêng (`LiveDrillKeyboard` trong `ChordDrillPage`, `DeviceLiveKeyboard` trong `DeviceCheckPage`, `MidiStatusIndicator` dùng `trackNotes: false` trong `AppShell`) để trang không bị re-render theo từng sự kiện MIDI.
- **Màn hình tập (`ChordDrillPage`, `EarDegreePage`):**
  - Ẩn toàn bộ panel cấu hình khi `status === 'running'` để giữ sân khấu tập tối giản, một việc chính.
  - Phản hồi đúng/sai/gợi ý dùng transition `80ms` (`--duration-instant`), vùng thông báo cố định `min-h` tránh nhảy layout, luôn kèm icon vector (`CheckIcon` / `CrossIcon` / `LightbulbIcon`) + chữ.
  - Phím tắt toàn màn hình hiển thị qua `<KeyboardShortcutHint>` (`Enter`, `Esc`, `H` trên Drill — tự tắt khi bật fallback bàn phím; `Space`, `1–7`, `Enter`, `Esc` trên Nghe bậc).

