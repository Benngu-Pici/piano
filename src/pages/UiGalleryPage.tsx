import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckIcon,
  ChordDisplay,
  CrossIcon,
  KeyboardShortcutHint,
  LightbulbIcon,
  Modal,
  MoonIcon,
  MusicPulseIcon,
  PIANO_RANGES,
  PianoKeyboard,
  ProgressRing,
  Select,
  Slider,
  StatTile,
  SunIcon,
  Tabs,
  Toast,
  Toggle,
  type ChordDisplayStatus,
} from '@/ui';

type KeyboardSizeKey = '61' | '76' | '88';

const KEYBOARD_SIZE_TABS = [
  { value: '61', label: '61 phím', badge: 'C2–C7' },
  { value: '76', label: '76 phím', badge: 'E1–G7' },
  { value: '88', label: '88 phím', badge: 'A0–C8' },
] as const;

const CHORD_STATUS_TABS: readonly { value: ChordDisplayStatus; label: string }[] = [
  { value: 'idle', label: 'Chờ bấm' },
  { value: 'correct', label: 'Đúng' },
  { value: 'wrong', label: 'Chưa đúng' },
  { value: 'hint', label: 'Gợi ý' },
];

const UNDERLINE_TABS = [
  { value: 'drill', label: 'Chord Drill', badge: 'F1' },
  { value: 'ear', label: 'Nghe bậc', badge: 'F2' },
  { value: 'quiz', label: 'Đố vòng', badge: 'F3' },
] as const;

const TONIC_OPTIONS = [
  { value: 'B♭', label: 'B♭ trưởng (Si giáng)' },
  { value: 'C', label: 'C trưởng (Đô)' },
  { value: 'E♭', label: 'E♭ trưởng (Mi giáng)' },
  { value: 'F♯', label: 'F♯ trưởng (Pha thăng)' },
  { value: 'A', label: 'A trưởng (La)' },
] as const;

const PRACTICE_SHORTCUTS = [
  { keys: 'Space', label: 'Phát lại' },
  { keys: '1–7', label: 'Trả lời bậc' },
  { keys: 'H', label: 'Gợi ý' },
  { keys: 'Enter', label: 'Câu tiếp' },
  { keys: 'Esc', label: 'Dừng phiên' },
] as const;

// E♭ đảo 1: G3 (55), B♭3 (58), E♭4 (63)
const DEMO_CORRECT_NOTES = [55, 58, 63] as const;
const DEMO_WRONG_NOTES = [61] as const;
const DEMO_HINT_NOTES = [67, 70, 75] as const;

export function UiGalleryPage() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.documentElement.classList.contains('dark');
  });

  const [chordStatus, setChordStatus] = useState<ChordDisplayStatus>('correct');
  const [keyboardSize, setKeyboardSize] = useState<KeyboardSizeKey>('76');
  const [showNoteNames, setShowNoteNames] = useState(true);
  const [showDegrees, setShowDegrees] = useState(true);
  const [keyTonic, setKeyTonic] = useState<string>('B♭');
  const [pressedNotes, setPressedNotes] = useState<Set<number>>(() => new Set([60]));

  const [featureTab, setFeatureTab] = useState<'drill' | 'ear' | 'quiz'>('drill');
  const [soundFeedback, setSoundFeedback] = useState(false);
  const [computerFallback, setComputerFallback] = useState(true);
  const [volume, setVolume] = useState(78);
  const [chordWindowMs, setChordWindowMs] = useState(65);
  const [modalOpen, setModalOpen] = useState(false);
  const [toastDismissed, setToastDismissed] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const handleKeyDown = useCallback((midi: number) => {
    setPressedNotes((prev) => {
      if (prev.has(midi)) return prev;
      const next = new Set(prev);
      next.add(midi);
      return next;
    });
  }, []);

  const handleKeyUp = useCallback((midi: number) => {
    setPressedNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const activeRange =
    keyboardSize === '61'
      ? PIANO_RANGES[61]
      : keyboardSize === '88'
        ? PIANO_RANGES[88]
        : PIANO_RANGES[76];

  return (
    <div className="min-h-screen bg-bg text-fg">
      {/* Sticky header với chuyển đổi Dark / Light mode */}
      <header className="sticky top-0 z-30 border-b border-border bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-fg font-display font-bold text-lg shadow-sm">
              PE
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-fg leading-tight">
                PianoEar — UI Gallery
              </h1>
              <p className="text-ui-xs text-fg-muted">
                Design System · T-030 · Đọc rõ từ xa 60–80 cm
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="primary" size="sm">
              {isDark ? 'Dark (mặc định)' : 'Light'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={isDark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
              onClick={() => setIsDark((prev) => !prev)}
            >
              {isDark ? 'Chuyển Light' : 'Chuyển Dark'}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-8 sm:px-6 lg:px-8">
        {/* 1. ChordDisplay & PianoKeyboard — trọng tâm màn hình tập */}
        <section aria-labelledby="section-practice" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="section-practice" className="font-display text-heading font-bold text-fg">
                1. ChordDisplay &amp; PianoKeyboard
              </h2>
              <p className="mt-1 text-ui-sm text-fg-muted">
                Chữ Display ≥ 96px trên desktop, phụ đề ≥ 28px, phản hồi màu kèm ký hiệu ✓ / ✗ / ?
                và đánh dấu C giữa (C4).
              </p>
            </div>
            <Tabs
              items={CHORD_STATUS_TABS}
              value={chordStatus}
              onChange={setChordStatus}
              ariaLabel="Chọn trạng thái ChordDisplay"
            />
          </div>

          <div className="flex flex-col gap-4">
            <ChordDisplay
              symbol="E♭"
              inversionLabel="đảo 1"
              degreeLabel="bậc 4 của B♭"
              status={chordStatus}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ChordDisplay
                symbol="F♯m7"
                inversionLabel="gốc"
                degreeLabel="bậc 6 của A"
                status="idle"
              />
              <ChordDisplay
                symbol="Cmaj7"
                inversionLabel="đảo 2"
                degreeLabel="bậc 1 của C"
                status="hint"
              />
            </div>
          </div>

          <Card padding="md" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <CardTitle>PianoKeyboard (SVG · React.memo từng phím)</CardTitle>
                <CardDescription>
                  Click hoặc chạm phím bất kỳ để thử trạng thái đang bấm (active). Trên mobile kéo
                  ngang để xem đủ quãng.
                </CardDescription>
              </div>
              <Tabs
                items={KEYBOARD_SIZE_TABS}
                value={keyboardSize}
                onChange={(v) => setKeyboardSize(v as KeyboardSizeKey)}
                ariaLabel="Chọn số phím bàn phím piano"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-3.5">
              <div className="flex flex-wrap items-center gap-5">
                <Toggle
                  size="sm"
                  checked={showNoteNames}
                  onChange={setShowNoteNames}
                  label="Hiện tên nốt"
                />
                <Toggle
                  size="sm"
                  checked={showDegrees}
                  onChange={setShowDegrees}
                  label="Hiện bậc"
                />
              </div>

              <div className="w-full sm:w-60">
                <Select
                  aria-label="Chọn tone để tính bậc"
                  options={TONIC_OPTIONS}
                  value={keyTonic}
                  onChange={setKeyTonic}
                />
              </div>
            </div>

            <PianoKeyboard
              range={activeRange}
              activeNotes={pressedNotes}
              correctNotes={DEMO_CORRECT_NOTES}
              wrongNotes={DEMO_WRONG_NOTES}
              hintNotes={DEMO_HINT_NOTES}
              showNoteNames={showNoteNames}
              showDegrees={showDegrees}
              keyTonic={keyTonic}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
            />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="correct" withStatusIcon>
                  Đúng (G3–B♭3–E♭4)
                </Badge>
                <Badge variant="wrong" withStatusIcon>
                  Sai (D♭4)
                </Badge>
                <Badge variant="active" withStatusIcon>
                  Đang bấm ({pressedNotes.size} phím)
                </Badge>
                <Badge variant="hint" withStatusIcon>
                  Gợi ý (G4–B♭4–E♭5)
                </Badge>
              </div>

              <KeyboardShortcutHint items={PRACTICE_SHORTCUTS} compact />
            </div>
          </Card>
        </section>

        {/* 2. Button, Badge, Tabs & Form Controls */}
        <section aria-labelledby="section-controls" className="flex flex-col gap-6">
          <h2 id="section-controls" className="font-display text-heading font-bold text-fg">
            2. Điều khiển &amp; Nhãn trạng thái
          </h2>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="flex flex-col gap-5">
              <CardHeader className="mb-0">
                <div>
                  <CardTitle>Button &amp; Badge</CardTitle>
                  <CardDescription>
                    Vùng chạm ≥ 44px, focus ring rõ ở cả 2 theme, hỗ trợ gắn phím tắt.
                  </CardDescription>
                </div>
              </CardHeader>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" shortcut="Enter">
                  Bắt đầu tập
                </Button>
                <Button variant="secondary" shortcut="Space">
                  Phát lại
                </Button>
                <Button variant="outline" shortcut="H" leftIcon={<LightbulbIcon size={17} />}>
                  Gợi ý
                </Button>
                <Button variant="ghost">Bỏ qua</Button>
                <Button variant="correct" leftIcon={<CheckIcon size={17} />}>
                  Chính xác
                </Button>
                <Button variant="danger" leftIcon={<CrossIcon size={17} />}>
                  Dừng phiên
                </Button>
                <Button variant="primary" disabled>
                  Đang khóa
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                <Badge variant="neutral">Tuần 1 / 9</Badge>
                <Badge variant="primary">Ballad 4/4</Badge>
                <Badge variant="correct" withStatusIcon>
                  Đúng liên tiếp ×8
                </Badge>
                <Badge variant="wrong" withStatusIcon>
                  Lệch quãng 3
                </Badge>
                <Badge variant="hint" withStatusIcon>
                  Đảo 1 — nốt bass G
                </Badge>
                <Badge variant="active" withStatusIcon>
                  MIDI 76 kết nối
                </Badge>
              </div>
            </Card>

            <Card className="flex flex-col gap-5">
              <CardHeader className="mb-0">
                <div>
                  <CardTitle>Tabs, Toggle, Slider &amp; Select</CardTitle>
                  <CardDescription>
                    Điều khiển cài đặt buổi tập, hỗ trợ điều hướng hoàn toàn bằng bàn phím.
                  </CardDescription>
                </div>
              </CardHeader>

              <Tabs
                variant="underline"
                items={UNDERLINE_TABS}
                value={featureTab}
                onChange={(v) => setFeatureTab(v as 'drill' | 'ear' | 'quiz')}
                ariaLabel="Chọn chế độ luyện tập"
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Toggle
                  checked={soundFeedback}
                  onChange={setSoundFeedback}
                  label="Âm thanh đúng/sai"
                  description="Tắt mặc định để không lẫn tiếng đàn"
                />
                <Toggle
                  checked={computerFallback}
                  onChange={setComputerFallback}
                  label="Bàn phím máy tính"
                  description="Dùng hàng phím A–; khi chưa cắm MIDI"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Slider
                  label="Âm lượng piano mẫu"
                  value={volume}
                  onChange={setVolume}
                  min={0}
                  max={100}
                  unit="%"
                />
                <Slider
                  label="Cửa sổ gom hợp âm"
                  value={chordWindowMs}
                  onChange={setChordWindowMs}
                  min={20}
                  max={150}
                  step={5}
                  unit="ms"
                  hint="Khuyến nghị 50–80 ms cho MIDI"
                />
              </div>

              <Select
                label="Tone luyện tập mặc định"
                options={TONIC_OPTIONS}
                value={keyTonic}
                onChange={setKeyTonic}
                hint="Áp dụng cho chế độ hiện bậc trên bàn phím"
              />
            </Card>
          </div>
        </section>

        {/* 3. ProgressRing, StatTile, Toast & Modal */}
        <section aria-labelledby="section-feedback" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="section-feedback" className="font-display text-heading font-bold text-fg">
              3. Chỉ số luyện tập, Thông báo &amp; Hộp thoại
            </h2>
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              Mở Modal mẫu
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Thời gian phản xạ TB"
              value="380"
              unit="ms"
              tone="primary"
              delta="Nhanh hơn 45 ms"
              hint="so với hôm qua"
              icon={<MusicPulseIcon size={18} />}
            />
            <StatTile
              label="Độ chính xác"
              value="94"
              unit="%"
              tone="correct"
              delta="47 / 50 câu"
              icon={<CheckIcon size={18} />}
            />
            <StatTile
              label="Chuỗi ngày tập"
              value="14"
              unit="ngày"
              tone="hint"
              hint="Kỷ lục: 14 ngày"
            />
            <StatTile
              label="Thời lượng hôm nay"
              value="45"
              unit="phút"
              hint="Mục tiêu: 60 phút"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="flex flex-wrap items-center justify-around gap-6 lg:col-span-5">
              <ProgressRing value={75} size={112} strokeWidth={9} tone="primary" sublabel="Hôm nay" />
              <ProgressRing value={94} size={112} strokeWidth={9} tone="correct" sublabel="Chính xác" />
              <ProgressRing value={33} size={112} strokeWidth={9} tone="hint" label="T3/9" sublabel="Lộ trình" />
            </Card>

            <div className="flex flex-col gap-3 lg:col-span-7">
              <Toast
                variant="correct"
                title="Đúng rồi — E♭ đảo 1 (340 ms)"
                description="Ba nốt G3 – B♭3 – E♭4 khớp hoàn toàn trong cửa sổ 65 ms."
              />
              <Toast
                variant="wrong"
                title="Chưa đúng — thiếu bậc 3 (G)"
                description="Bạn vừa bấm D♭4 thay vì B♭3. Nhấn H để xem vị trí gợi ý."
              />
              {!toastDismissed && (
                <Toast
                  variant="hint"
                  title="Gợi ý: E♭ trưởng đảo 1"
                  description="Đặt ngón út tay trái hoặc ngón cái tay phải tại G3, giữ B♭3 – E♭4 ở trên."
                  onDismiss={() => setToastDismissed(true)}
                />
              )}
              <Toast
                variant="active"
                title="Đã nhận MIDI Controller (76 phím)"
                description="Độ trễ đầu vào ổn định < 10 ms. Sẵn sàng bắt đầu bài tập."
              />
            </div>
          </div>
        </section>

        {/* 4. Token Preview */}
        <section aria-labelledby="section-tokens" className="flex flex-col gap-4 pb-8">
          <h2 id="section-tokens" className="font-display text-heading font-bold text-fg">
            4. Hệ thống Token màu
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { name: 'Primary', swatch: 'bg-primary text-primary-fg', token: '--pe-primary' },
              { name: 'Correct', swatch: 'bg-correct text-correct-fg', token: '--pe-correct' },
              { name: 'Wrong', swatch: 'bg-wrong text-wrong-fg', token: '--pe-wrong' },
              { name: 'Hint', swatch: 'bg-hint text-hint-fg', token: '--pe-hint' },
              { name: 'Active', swatch: 'bg-active text-active-fg', token: '--pe-active' },
              { name: 'Surface', swatch: 'bg-surface text-fg border border-border', token: '--pe-surface' },
            ].map((item) => (
              <div
                key={item.name}
                className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm"
              >
                <div className={`flex h-16 items-end p-3 font-semibold text-ui-sm ${item.swatch}`}>
                  {item.name}
                </div>
                <div className="px-3 py-2 font-mono text-ui-xs text-fg-muted">{item.token}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Cài đặt nhanh phiên Chord Drill"
        description="Hộp thoại hỗ trợ đóng bằng phím Esc, click nền ngoài và tự trả focus về nút mở."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" shortcut="Enter" onClick={() => setModalOpen(false)}>
              Lưu &amp; tiếp tục
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Số phím hiển thị"
            options={[
              { value: '61', label: '61 phím (C2–C7)' },
              { value: '76', label: '76 phím (E1–G7)' },
              { value: '88', label: '88 phím (A0–C8)' },
            ]}
            value={keyboardSize}
            onChange={(v) => setKeyboardSize(v as KeyboardSizeKey)}
          />
          <Slider
            label="Cửa sổ gom hợp âm"
            value={chordWindowMs}
            onChange={setChordWindowMs}
            min={20}
            max={150}
            step={5}
            unit="ms"
          />
        </div>
      </Modal>
    </div>
  );
}
