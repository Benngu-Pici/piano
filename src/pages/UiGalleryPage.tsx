import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { strings, t } from '@/content';
import { useSettings } from '@/store/settings';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckIcon,
  ChordDisplay,
  ChordProView,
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
  type ChordProFontScale,
  type ChordProMode,
  type SongLine,
} from '@/ui';
import { AppShell } from './AppShell';
import { ChordDrillPage } from './ChordDrillPage';
import { DeviceCheckPage } from './DeviceCheckPage';
import { EarDegreePage } from './EarDegreePage';
import { HomePage } from './HomePage';
import { ProgressionQuizPage } from './ProgressionQuizPage';

type KeyboardSizeKey = '61' | '76' | '88';
type PreviewTarget = 'gallery' | 'home' | 'drill' | 'ear' | 'quiz' | 'device';

const KEYBOARD_SIZE_TABS = [
  { value: '61', label: strings.piano.size61 },
  { value: '76', label: strings.piano.size76 },
  { value: '88', label: strings.piano.size88 },
] as const;

const CHORD_STATUS_TABS: readonly { value: ChordDisplayStatus; label: string }[] = [
  { value: 'idle', label: strings.chord.targetLabel },
  { value: 'correct', label: strings.status.correct },
  { value: 'wrong', label: strings.status.wrong },
  { value: 'hint', label: strings.status.hint },
];

const UNDERLINE_TABS = [
  { value: 'drill', label: strings.nav.drill, badge: 'F1' },
  { value: 'ear', label: strings.nav.ear, badge: 'F2' },
  { value: 'quiz', label: strings.nav.quiz, badge: 'F3' },
] as const;

const PREVIEW_TABS: readonly { value: PreviewTarget; label: string }[] = [
  { value: 'gallery', label: 'UI Gallery' },
  { value: 'home', label: strings.nav.home },
  { value: 'drill', label: strings.nav.drill },
  { value: 'ear', label: strings.nav.ear },
  { value: 'quiz', label: strings.nav.quiz },
  { value: 'device', label: strings.nav.device },
];

const TONIC_OPTIONS = [
  { value: 'B♭', label: t(strings.theory.keyMajor, { key: 'B♭' }) },
  { value: 'C', label: t(strings.theory.keyMajor, { key: 'C' }) },
  { value: 'E♭', label: t(strings.theory.keyMajor, { key: 'E♭' }) },
  { value: 'F♯', label: t(strings.theory.keyMajor, { key: 'F♯' }) },
  { value: 'A', label: t(strings.theory.keyMajor, { key: 'A' }) },
] as const;

const PRACTICE_SHORTCUTS = [
  { keys: strings.shortcuts.keys.space, label: strings.shortcuts.replay },
  { keys: strings.shortcuts.keys.digits, label: strings.shortcuts.degrees },
  { keys: strings.shortcuts.keys.hint, label: strings.shortcuts.hintAction },
  { keys: strings.shortcuts.keys.enter, label: strings.shortcuts.next },
  { keys: strings.shortcuts.keys.esc, label: strings.shortcuts.stop },
] as const;

// E♭ đảo 1: G3 (55), B♭3 (58), E♭4 (63)
const DEMO_CORRECT_NOTES = [55, 58, 63] as const;
const DEMO_WRONG_NOTES = [61] as const;
const DEMO_HINT_NOTES = [67, 70, 75] as const;

const CHORDPRO_MODE_TABS: readonly { value: ChordProMode; label: string }[] = [
  { value: 'name', label: strings.songs.showChords },
  { value: 'degree', label: strings.songs.showDegrees },
];

const CHORDPRO_SCALE_TABS: readonly { value: string; label: string }[] = [
  { value: '1', label: '1×' },
  { value: '1.25', label: '1.25×' },
  { value: '1.5', label: '1.5×' },
  { value: '2', label: '2×' },
];

/** Lời mẫu viết tay từ `src/content/songs.ts` ("Chiều phố nhỏ (lời mẫu)"), thêm dòng dạo đầu rỗng lời. */
const DEMO_SONG_LINES: readonly SongLine[] = [
  { kind: 'directive', name: 'title', value: 'Chiều phố nhỏ (lời mẫu)' },
  { kind: 'directive', name: 'key', value: 'C' },
  { kind: 'directive', name: 'tempo', value: '72' },
  { kind: 'directive', name: 'time', value: '4/4' },
  {
    kind: 'directive',
    name: 'comment',
    value: 'Lời mẫu tự viết để tập đệm — phiên khúc 1–5–6–4, điệp khúc 4–5–3–6, kết 4–4m–1',
  },
  { kind: 'section', label: strings.songs.sections.intro },
  {
    kind: 'lyric',
    segments: [
      { chord: 'C', text: '' },
      { chord: 'G', text: '' },
      { chord: 'Am', text: '' },
      { chord: 'F', text: '' },
    ],
  },
  { kind: 'empty' },
  { kind: 'section', label: strings.songs.sections.verse },
  {
    kind: 'lyric',
    segments: [
      { chord: 'C', text: 'Chiều nay phố nhỏ ' },
      { chord: 'G', text: 'mưa giăng thật khẽ' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'Am', text: 'Tách trà còn ấm ' },
      { chord: 'F', text: 'bên ô cửa quen' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'C', text: 'Bước chân ai đó ' },
      { chord: 'G', text: 'qua hiên vội vã' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'Am', text: 'Để lại câu hát ' },
      { chord: 'F', text: 'vương trên lối ' },
      { chord: 'G', text: 'mềm' },
    ],
  },
  { kind: 'empty' },
  { kind: 'section', label: strings.songs.sections.chorus },
  {
    kind: 'lyric',
    segments: [
      { chord: 'F', text: 'Hát lên ' },
      { chord: 'G', text: 'đi, cho ' },
      { chord: 'Em', text: 'mưa thôi ' },
      { chord: 'Am', text: 'buồn' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'F', text: 'Hát lên ' },
      { chord: 'G', text: 'đi, cho ' },
      { chord: 'Em', text: 'phố thêm ' },
      { chord: 'Am', text: 'gần' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'F', text: 'Một câu ' },
      { chord: 'G', text: 'ca nhỏ ' },
      { chord: 'Em', text: 'trong đêm ' },
      { chord: 'Am', text: 'nay' },
    ],
  },
  {
    kind: 'lyric',
    segments: [
      { chord: 'F', text: 'Ru ta ' },
      { chord: 'Fm', text: 'yên giấc ' },
      { chord: 'C', text: 'thôi' },
    ],
  },
];

const DEMO_SONG_DEGREES: Readonly<Record<string, string>> = {
  C: '1',
  G: '5',
  Am: '6m',
  F: '4',
  Em: '3m',
  Fm: '4m',
};

const DEMO_HIGHLIGHTABLE_LINES = [9, 10, 11, 12, 15, 16, 17, 18] as const;

function formatDemoChordSymbol(symbol: string): string {
  return symbol.replace(/b/g, strings.theory.flat).replace(/#/g, strings.theory.sharp);
}

function parsePreview(raw: string | null): PreviewTarget {
  if (raw === 'home' || raw === 'drill' || raw === 'ear' || raw === 'quiz' || raw === 'device')
    return raw;
  return 'gallery';
}

export function UiGalleryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const preview = parsePreview(searchParams.get('preview'));
  const standalone = searchParams.get('standalone') === '1';

  const theme = useSettings((s) => s.theme);
  const toggleTheme = useSettings((s) => s.toggleTheme);
  const isDark = theme === 'dark';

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

  const [chordProMode, setChordProMode] = useState<ChordProMode>('name');
  const [chordProScale, setChordProScale] = useState<ChordProFontScale>(1.25);
  const [showSongChords, setShowSongChords] = useState(true);
  const [highlightStep, setHighlightStep] = useState(0);

  const renderDemoChord = useCallback(
    (symbol: string) =>
      chordProMode === 'degree'
        ? (DEMO_SONG_DEGREES[symbol] ?? symbol)
        : formatDemoChordSymbol(symbol),
    [chordProMode],
  );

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

  const setPreview = (next: PreviewTarget) => {
    if (next === 'gallery') {
      setSearchParams({});
    } else {
      setSearchParams({ preview: next });
    }
  };

  if (preview !== 'gallery') {
    const previewPath =
      preview === 'home'
        ? '/'
        : preview === 'drill'
          ? '/drill'
          : preview === 'ear'
            ? '/ear'
            : preview === 'quiz'
              ? '/quiz'
              : '/device';

    const pageElement =
      preview === 'home' ? (
        <HomePage />
      ) : preview === 'drill' ? (
        <ChordDrillPage />
      ) : preview === 'ear' ? (
        <EarDegreePage />
      ) : preview === 'quiz' ? (
        <ProgressionQuizPage />
      ) : (
        <DeviceCheckPage />
      );

    return (
      <div className="min-h-dvh bg-bg text-fg">
        {!standalone && (
          <div className="border-b border-border bg-surface-muted px-4 py-2">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <Tabs
                items={PREVIEW_TABS}
                value={preview}
                onChange={setPreview}
                ariaLabel={strings.nav.menu}
              />
              <Button variant="ghost" size="sm" onClick={() => setPreview('gallery')}>
                {strings.common.back}
              </Button>
            </div>
          </div>
        )}
        <AppShell previewPath={previewPath}>{pageElement}</AppShell>
      </div>
    );
  }

  const activeRange =
    keyboardSize === '61'
      ? PIANO_RANGES[61]
      : keyboardSize === '88'
        ? PIANO_RANGES[88]
        : PIANO_RANGES[76];

  return (
    <div className="min-h-screen bg-bg text-fg">
      {/* Sticky header với chuyển đổi Dark / Light mode và chuyển xem trước các page */}
      <header className="sticky top-0 z-30 border-b border-border bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-fg font-display font-bold text-lg shadow-sm">
              PE
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-fg leading-tight">
                {strings.app.name} — UI Gallery
              </h1>
              <p className="text-ui-xs text-fg-muted">{strings.app.tagline}</p>
            </div>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-3">
            <div className="max-w-full overflow-x-auto">
              <Tabs
                items={PREVIEW_TABS}
                value={preview}
                onChange={setPreview}
                ariaLabel={strings.nav.menu}
              />
            </div>
            <Badge variant="primary" size="sm">
              {isDark ? strings.theme.dark : strings.theme.light}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={isDark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
              onClick={toggleTheme}
            >
              {isDark ? strings.theme.switchToLight : strings.theme.switchToDark}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-8 sm:px-6 lg:px-8">
        {/* 1. ChordDisplay & PianoKeyboard */}
        <section aria-labelledby="section-practice" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="section-practice" className="font-display text-heading font-bold text-fg">
                1. ChordDisplay &amp; PianoKeyboard
              </h2>
              <p className="mt-1 text-ui-sm text-fg-muted">{strings.drill.subtitle}</p>
            </div>
            <Tabs
              items={CHORD_STATUS_TABS}
              value={chordStatus}
              onChange={setChordStatus}
              ariaLabel={strings.chord.targetLabel}
            />
          </div>

          <div className="flex flex-col gap-4">
            <ChordDisplay
              symbol="E♭"
              inversionLabel={strings.theory.inversions[1]}
              degreeLabel={t(strings.theory.degreeOfKey, { degree: 4, key: 'B♭' })}
              status={chordStatus}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ChordDisplay
                symbol="F♯m7"
                inversionLabel={strings.theory.inversions[0]}
                degreeLabel={t(strings.theory.degreeOfKey, { degree: 6, key: 'A' })}
                status="idle"
              />
              <ChordDisplay
                symbol="Cmaj7"
                inversionLabel={strings.theory.inversions[2]}
                degreeLabel={t(strings.theory.degreeOfKey, { degree: 1, key: 'C' })}
                status="hint"
              />
            </div>
          </div>

          <Card padding="md" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <CardTitle>{strings.piano.ariaLabel}</CardTitle>
                <CardDescription>{strings.device.pressAnyKey}</CardDescription>
              </div>
              <Tabs
                items={KEYBOARD_SIZE_TABS}
                value={keyboardSize}
                onChange={(v) => setKeyboardSize(v as KeyboardSizeKey)}
                ariaLabel={strings.settings.keyCount}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-3.5">
              <div className="flex flex-wrap items-center gap-5">
                <Toggle
                  size="sm"
                  checked={showNoteNames}
                  onChange={setShowNoteNames}
                  label={strings.piano.showNoteNames}
                />
                <Toggle
                  size="sm"
                  checked={showDegrees}
                  onChange={setShowDegrees}
                  label={strings.piano.showDegrees}
                />
              </div>

              <div className="w-full sm:w-60">
                <Select
                  aria-label={strings.common.key}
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
                  {strings.status.correct} (G3–B♭3–E♭4)
                </Badge>
                <Badge variant="wrong" withStatusIcon>
                  {strings.feedback.wrong} (D♭4)
                </Badge>
                <Badge variant="active" withStatusIcon>
                  {strings.status.active} ({pressedNotes.size})
                </Badge>
                <Badge variant="hint" withStatusIcon>
                  {strings.status.hint} (G4–B♭4–E♭5)
                </Badge>
              </div>

              <KeyboardShortcutHint items={PRACTICE_SHORTCUTS} compact />
            </div>
          </Card>
        </section>

        {/* 2. ChordProView */}
        <section aria-labelledby="section-chordpro" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="section-chordpro" className="font-display text-heading font-bold text-fg">
                2. ChordProView
              </h2>
              <p className="mt-1 text-ui-sm text-fg-muted">{strings.songs.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Tabs
                items={CHORDPRO_MODE_TABS}
                value={chordProMode}
                onChange={setChordProMode}
                ariaLabel={strings.songs.showDegrees}
              />
              <Tabs
                items={CHORDPRO_SCALE_TABS}
                value={String(chordProScale)}
                onChange={(v) => setChordProScale(Number(v) as ChordProFontScale)}
                ariaLabel={strings.settings.displaySection}
              />
            </div>
          </div>

          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Chiều phố nhỏ (lời mẫu)</CardTitle>
                  <Badge variant="neutral" size="sm">
                    {strings.common.sampleLyricsBadge}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-ui-xs text-fg-muted">
                  <Badge variant="primary" size="sm">
                    {t(strings.songs.originalKey, { key: 'C' })}
                  </Badge>
                  <span>{t(strings.songs.tempo, { bpm: 72 })}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t(strings.songs.timeSignature, { ts: '4/4' })}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <Toggle
                  size="sm"
                  checked={showSongChords}
                  onChange={setShowSongChords}
                  label={strings.songs.showChords}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setHighlightStep((prev) => (prev + 1) % DEMO_HIGHLIGHTABLE_LINES.length)
                  }
                >
                  {strings.common.next}
                </Button>
              </div>
            </div>

            <div className="max-w-3xl">
              <ChordProView
                lines={DEMO_SONG_LINES}
                renderChord={renderDemoChord}
                mode={chordProMode}
                fontScale={chordProScale}
                highlightLine={DEMO_HIGHLIGHTABLE_LINES[highlightStep]}
                showChords={showSongChords}
              />
            </div>
          </Card>
        </section>

        {/* 3. Button, Badge, Tabs & Form Controls */}
        <section aria-labelledby="section-controls" className="flex flex-col gap-6">
          <h2 id="section-controls" className="font-display text-heading font-bold text-fg">
            3. Button, Badge, Tabs &amp; {strings.common.settings}
          </h2>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="flex flex-col gap-5">
              <CardHeader className="mb-0">
                <div>
                  <CardTitle>Button &amp; Badge</CardTitle>
                  <CardDescription>{strings.shortcuts.midiAnswer}</CardDescription>
                </div>
              </CardHeader>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" shortcut={strings.shortcuts.keys.enter}>
                  {strings.common.start}
                </Button>
                <Button variant="secondary" shortcut={strings.shortcuts.keys.space}>
                  {strings.common.replay}
                </Button>
                <Button
                  variant="outline"
                  shortcut={strings.shortcuts.keys.hint}
                  leftIcon={<LightbulbIcon size={17} />}
                >
                  {strings.common.hint}
                </Button>
                <Button variant="ghost">{strings.common.skip}</Button>
                <Button variant="correct" leftIcon={<CheckIcon size={17} />}>
                  {strings.status.correct}
                </Button>
                <Button variant="danger" leftIcon={<CrossIcon size={17} />}>
                  {strings.shortcuts.stop}
                </Button>
                <Button variant="primary" disabled>
                  {strings.common.loading}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                <Badge variant="neutral">
                  {t(strings.home.weekOf, { index: 1, title: strings.home.currentWeek })}
                </Badge>
                <Badge variant="primary">{strings.activities.chordDrill}</Badge>
                <Badge variant="correct" withStatusIcon>
                  {t(strings.feedback.streakCount, { n: 8 })}
                </Badge>
                <Badge variant="wrong" withStatusIcon>
                  {strings.status.wrong}
                </Badge>
                <Badge variant="hint" withStatusIcon>
                  {strings.status.hint}
                </Badge>
                <Badge variant="active" withStatusIcon>
                  {strings.status.active}
                </Badge>
              </div>
            </Card>

            <Card className="flex flex-col gap-5">
              <CardHeader className="mb-0">
                <div>
                  <CardTitle>Tabs, Toggle, Slider &amp; Select</CardTitle>
                  <CardDescription>{strings.settings.displaySection}</CardDescription>
                </div>
              </CardHeader>

              <Tabs
                variant="underline"
                items={UNDERLINE_TABS}
                value={featureTab}
                onChange={(v) => setFeatureTab(v as 'drill' | 'ear' | 'quiz')}
                ariaLabel={strings.ear.modeLabel}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Toggle
                  checked={soundFeedback}
                  onChange={setSoundFeedback}
                  label={strings.settings.feedbackSound}
                  description={strings.settings.feedbackSoundHelp}
                />
                <Toggle
                  checked={computerFallback}
                  onChange={setComputerFallback}
                  label={strings.settings.fallbackKeyboard}
                  description={strings.device.fallbackHelp}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Slider
                  label={strings.settings.pianoVolume}
                  value={volume}
                  onChange={setVolume}
                  min={0}
                  max={100}
                  valueLabel={t(strings.common.percent, { n: volume })}
                />
                <Slider
                  label={strings.settings.chordWindow}
                  value={chordWindowMs}
                  onChange={setChordWindowMs}
                  min={40}
                  max={400}
                  step={5}
                  valueLabel={t(strings.settings.chordWindowValue, { ms: chordWindowMs })}
                  hint={strings.settings.chordWindowHelp}
                />
              </div>

              <Select
                label={strings.common.key}
                options={TONIC_OPTIONS}
                value={keyTonic}
                onChange={setKeyTonic}
              />
            </Card>
          </div>
        </section>

        {/* 4. ProgressRing, StatTile, Toast & Modal */}
        <section aria-labelledby="section-feedback" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="section-feedback" className="font-display text-heading font-bold text-fg">
              4. ProgressRing, StatTile, Toast &amp; Modal
            </h2>
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              {strings.common.settings}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={strings.common.reactionTime}
              value={t(strings.common.milliseconds, { n: 380 })}
              tone="primary"
              delta={strings.feedback.fast}
              icon={<MusicPulseIcon size={18} />}
            />
            <StatTile
              label={strings.common.accuracy}
              value={t(strings.common.percent, { n: 94 })}
              tone="correct"
              delta={t(strings.common.correctCount, { n: 47, total: 50 })}
              icon={<CheckIcon size={18} />}
            />
            <StatTile
              label={strings.home.streak}
              value={t(strings.log.days, { n: 14 })}
              tone="hint"
              hint={strings.feedback.newRecord}
            />
            <StatTile
              label={strings.log.today}
              value={t(strings.common.minutes, { n: 45 })}
              hint={t(strings.home.todayProgress, { done: 45, total: 60 })}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="flex flex-wrap items-center justify-around gap-6 lg:col-span-5">
              <ProgressRing
                value={75}
                size={112}
                strokeWidth={9}
                tone="primary"
                sublabel={strings.log.today}
              />
              <ProgressRing
                value={94}
                size={112}
                strokeWidth={9}
                tone="correct"
                sublabel={strings.common.accuracy}
              />
              <ProgressRing
                value={33}
                size={112}
                strokeWidth={9}
                tone="hint"
                label="3/9"
                sublabel={strings.home.currentWeek}
              />
            </Card>

            <div className="flex flex-col gap-3 lg:col-span-7">
              <Toast
                variant="correct"
                title={strings.feedback.correct}
                description={t(strings.drill.reaction, { ms: 340 })}
              />
              <Toast
                variant="wrong"
                title={strings.status.wrong}
                description={t(strings.feedback.almost, { missing: 'G' })}
              />
              {!toastDismissed && (
                <Toast
                  variant="hint"
                  title={strings.status.hint}
                  description={t(strings.drill.hintText, { notes: 'G3 B♭3 E♭4' })}
                  onDismiss={() => setToastDismissed(true)}
                />
              )}
              <Toast
                variant="active"
                title={t(strings.device.statusConnected, { name: 'MIDI 76' })}
                description={strings.device.soundReady}
              />
            </div>
          </div>
        </section>

        {/* 5. Token Preview */}
        <section aria-labelledby="section-tokens" className="flex flex-col gap-4 pb-8">
          <h2 id="section-tokens" className="font-display text-heading font-bold text-fg">
            5. Design Tokens
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { name: 'Primary', swatch: 'bg-primary text-primary-fg', token: '--pe-primary' },
              {
                name: strings.status.correct,
                swatch: 'bg-correct text-correct-fg',
                token: '--pe-correct',
              },
              {
                name: strings.feedback.wrong,
                swatch: 'bg-wrong text-wrong-fg',
                token: '--pe-wrong',
              },
              { name: strings.status.hint, swatch: 'bg-hint text-hint-fg', token: '--pe-hint' },
              {
                name: strings.status.active,
                swatch: 'bg-active text-active-fg',
                token: '--pe-active',
              },
              {
                name: 'Surface',
                swatch: 'bg-surface text-fg border border-border',
                token: '--pe-surface',
              },
            ].map((item) => (
              <div
                key={item.token}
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
        title={strings.settings.title}
        description={strings.settings.keyboardSection}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {strings.common.cancel}
            </Button>
            <Button
              variant="primary"
              shortcut={strings.shortcuts.keys.enter}
              onClick={() => setModalOpen(false)}
            >
              {strings.common.save}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Select
            label={strings.settings.keyCount}
            options={[
              { value: '61', label: strings.settings.keyCountRanges[61] },
              { value: '76', label: strings.settings.keyCountRanges[76] },
              { value: '88', label: strings.settings.keyCountRanges[88] },
            ]}
            value={keyboardSize}
            onChange={(v) => setKeyboardSize(v as KeyboardSizeKey)}
          />
          <Slider
            label={strings.settings.chordWindow}
            value={chordWindowMs}
            onChange={setChordWindowMs}
            min={40}
            max={400}
            step={5}
            valueLabel={t(strings.settings.chordWindowValue, { ms: chordWindowMs })}
          />
        </div>
      </Modal>
    </div>
  );
}
