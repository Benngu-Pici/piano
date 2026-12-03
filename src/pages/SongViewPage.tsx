import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { strings, t } from '@/content';
import {
  songLabelModeName,
  songText,
  useSongView,
  useTouchQuality,
  type SongChordItem,
  type SongFontScale,
  type SongKeyOption,
  type SongLabelMode,
  type SongViewApi,
} from '@/features';
import { suspendKeyboardFallback } from '@/io';
import { SONG_FONT_SCALES, useSettings } from '@/store/settings';
import {
  ArrowLeftIcon,
  Badge,
  Card,
  ChevronDownIcon,
  ChordProView,
  CrossIcon,
  InfoIcon,
  KeyboardShortcutHint,
  MinusIcon,
  MusicNoteIcon,
  PlusIcon,
  RefreshIcon,
  StarIcon,
  Toggle,
  type ShortcutItem,
} from '@/ui';
import { cn } from '@/ui/cn';
import {
  formatSignedOffset,
  hasModifierKey,
  isInteractiveTarget,
  normalizeKeyOffset,
} from './pageUtils';
import { TouchQualityCard } from './TouchQualityCard';

const LABEL_MODES: readonly SongLabelMode[] = ['name', 'degree', 'roman'];
const FONT_PREVIEW_PX: Readonly<Record<SongFontScale, number>> = {
  1: 14,
  1.25: 16,
  1.5: 19,
  2: 22,
};

const SHORTCUTS: readonly ShortcutItem[] = [
  { keys: strings.shortcuts.keys.transpose, label: strings.shortcuts.transpose },
  { keys: strings.shortcuts.keys.degreeToggle, label: strings.shortcuts.degreeToggle },
];

/** Thuộc tính đánh dấu thanh công cụ: nút trong đó không chặn phím tắt +/−/D. */
const TOOLBAR_ATTR = 'data-song-toolbar';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg';

function isPlus(e: KeyboardEvent): boolean {
  return e.key === '+' || e.key === '=' || e.code === 'NumpadAdd';
}

function isMinus(e: KeyboardEvent): boolean {
  return e.key === '-' || e.key === '_' || e.key === '−' || e.code === 'NumpadSubtract';
}

/**
 * Bỏ qua phím tắt khi focus ở phần tử tương tác — trừ nút bấm trong thanh công cụ của bài
 * (+/−/D không có nghĩa riêng với nút, nên vẫn dời tone được ngay sau khi bấm −1/+1).
 * Ô chọn tone vẫn bị bỏ qua (gõ chữ D sẽ nhảy option).
 */
function shouldIgnoreShortcut(target: EventTarget | null): boolean {
  if (!isInteractiveTarget(target)) return false;
  if (!(target instanceof Element)) return true;
  const inToolbar = target.closest(`[${TOOLBAR_ATTR}]`) !== null;
  return !(inToolbar && target.closest('button') !== null);
}

/** − / + dời tone, D bật/tắt bậc. */
function useSongViewShortcuts(api: SongViewApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hasModifierKey(e) || shouldIgnoreShortcut(e.target)) return;
      const a = apiRef.current;
      if (a.status !== 'ready') return;
      if (isPlus(e)) {
        e.preventDefault();
        a.transposeUp();
      } else if (isMinus(e)) {
        e.preventDefault();
        a.transposeDown();
      } else if (e.code === 'KeyD' && !e.repeat) {
        e.preventDefault();
        a.toggleDegree();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/* ------------------------------------------------------------------ */
/* Thanh công cụ                                                        */
/* ------------------------------------------------------------------ */

function ToolbarDivider() {
  return <span aria-hidden="true" className="hidden h-8 w-px shrink-0 bg-border md:block" />;
}

function SegmentButton({
  pressed,
  onClick,
  label,
  title,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  label?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-md border px-3 text-ui-sm font-medium cursor-pointer select-none whitespace-nowrap',
        'transition-colors duration-fast',
        FOCUS_RING,
        pressed
          ? 'border-primary-border bg-primary-soft font-semibold text-primary-text'
          : 'border-transparent text-fg-muted hover:bg-surface-elevated hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

function IconToolButton({
  onClick,
  label,
  disabled,
  children,
  text,
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
  children: ReactNode;
  text?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={cn(
        'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border bg-surface-elevated text-fg cursor-pointer',
        'transition-colors duration-fast hover:border-border-strong hover:bg-surface-muted',
        'disabled:cursor-not-allowed disabled:opacity-45',
        text && 'px-3 text-ui-sm font-medium',
        FOCUS_RING,
      )}
    >
      {children}
      {text && <span className="whitespace-nowrap">{text}</span>}
    </button>
  );
}

function keyOptionLabel(o: SongKeyOption): string {
  return o.isOriginal
    ? t(strings.songs.originalKey, { key: o.label })
    : `${o.label} (${formatSignedOffset(o.offset)})`;
}

function SongToolbar({ v }: { v: SongViewApi }) {
  const selectId = useId();
  const selectedOffset = normalizeKeyOffset(v.offset);
  const toolbarProps = { [TOOLBAR_ATTR]: '' };

  return (
    <div
      {...toolbarProps}
      role="group"
      aria-label={strings.songs.toolbarLabel}
      className={cn(
        'sticky top-14 z-20 -mx-4 border-y border-border bg-bg/95 px-4 py-2 backdrop-blur-md',
        'sm:-mx-6 sm:px-6 md:top-0 md:mx-0 md:rounded-lg md:border md:bg-surface/95 md:px-3 md:shadow-sm',
      )}
    >
      <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap md:overflow-visible">
        {/* Tone: −1 · chọn tone · +1 · về gốc */}
        <div
          role="group"
          aria-label={strings.common.key}
          className="flex shrink-0 items-center gap-1.5"
        >
          <IconToolButton onClick={v.transposeDown} label={strings.songs.transposeDownLabel}>
            <MinusIcon size={20} />
          </IconToolButton>
          <label htmlFor={selectId} className="sr-only">
            {strings.common.key}
          </label>
          <div className="relative">
            <select
              id={selectId}
              data-testid="song-key-select"
              value={String(selectedOffset)}
              onChange={(e) => v.setOffset(Number(e.target.value))}
              className={cn(
                'min-h-11 min-w-[8.5rem] appearance-none rounded-md border border-border-strong bg-surface py-2 pl-3 pr-9',
                'font-display text-base font-bold text-fg cursor-pointer hover:border-fg-muted transition-colors duration-fast',
                FOCUS_RING,
              )}
            >
              {v.keyOptions.map((o) => (
                <option key={o.key} value={String(o.offset)}>
                  {keyOptionLabel(o)}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-fg-muted">
              <ChevronDownIcon size={16} />
            </span>
          </div>
          <IconToolButton onClick={v.transposeUp} label={strings.songs.transposeUpLabel}>
            <PlusIcon size={20} />
          </IconToolButton>
          <IconToolButton
            onClick={v.resetToOriginal}
            label={strings.songs.resetKey}
            disabled={v.offset === 0}
          >
            <RefreshIcon size={18} />
          </IconToolButton>
        </div>

        <ToolbarDivider />

        {/* Nhãn hợp âm: tên / bậc / La Mã (D) */}
        <div
          role="group"
          aria-label={songText('labelMode')}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface-muted p-0.5"
        >
          {LABEL_MODES.map((m) => (
            <SegmentButton key={m} pressed={v.labelMode === m} onClick={() => v.setLabelMode(m)}>
              {songLabelModeName(m)}
            </SegmentButton>
          ))}
        </div>

        <ToolbarDivider />

        {/* Cỡ chữ */}
        <div
          role="group"
          aria-label={songText('fontScale')}
          className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
        >
          {SONG_FONT_SCALES.map((s) => {
            const percent = t(strings.common.percent, { n: Math.round(s * 100) });
            return (
              <SegmentButton
                key={s}
                pressed={v.fontScale === s}
                onClick={() => v.setFontScale(s)}
                label={`${songText('fontScale')} ${percent}`}
                title={percent}
              >
                <span
                  aria-hidden="true"
                  className="font-display font-bold leading-none"
                  style={{ fontSize: FONT_PREVIEW_PX[s] }}
                >
                  A
                </span>
              </SegmentButton>
            );
          })}
        </div>

        <ToolbarDivider />

        {/* Tone của bạn */}
        <div
          role="group"
          aria-label={strings.songs.yourKey}
          title={strings.songs.yourKeyHelp}
          className="flex shrink-0 items-center gap-1.5"
        >
          {v.isYourKey && v.yourKeyDisplay !== null ? (
            <Badge
              variant="primary"
              size="md"
              icon={<StarIcon size={15} />}
              data-testid="song-your-key"
            >
              {`${strings.songs.yourKey}: ${v.yourKeyDisplay}`}
            </Badge>
          ) : (
            <IconToolButton
              onClick={() => v.saveYourKey()}
              label={t(strings.songs.saveYourKey, { key: v.currentKeyDisplay })}
              text={strings.songs.saveYourKeyShort}
            >
              <StarIcon size={18} />
            </IconToolButton>
          )}
          {v.yourKey !== null && !v.isYourKey && v.yourKeyDisplay !== null && (
            <IconToolButton
              onClick={v.applyYourKey}
              label={`${songText('applyYourKey')} (${v.yourKeyDisplay})`}
              text={`${songText('applyYourKey')} (${v.yourKeyDisplay})`}
            >
              <StarIcon size={18} className="text-primary-text" />
            </IconToolButton>
          )}
          {v.yourKey !== null && (
            <IconToolButton onClick={() => v.saveYourKey(null)} label={songText('clearYourKey')}>
              <CrossIcon size={18} />
            </IconToolButton>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dải hợp âm                                                           */
/* ------------------------------------------------------------------ */

const ChordStrip = memo(function ChordStrip({
  chords,
  degreeMode,
  degreeSummary,
}: {
  chords: readonly SongChordItem[];
  degreeMode: boolean;
  degreeSummary: string;
}) {
  const headingId = useId();
  if (chords.length === 0) return null;
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2
          id={headingId}
          className="text-ui-sm font-semibold uppercase tracking-wider text-fg-muted"
        >
          {songText('chordsUsed')}
        </h2>
        {degreeSummary !== '' && (
          <p className="text-ui-sm text-fg-muted">
            {strings.songs.progressionsUsed}:{' '}
            <span
              data-testid="song-degrees"
              className="font-mono text-base font-semibold tabular-nums text-hint-text"
            >
              {degreeSummary}
            </span>
          </p>
        )}
      </div>
      <ul data-testid="song-chords" className="flex flex-wrap gap-2">
        {chords.map((c) => (
          <li
            key={c.symbol}
            title={c.name}
            data-chord-label={c.label}
            className="flex min-w-14 flex-col items-center rounded-md border border-border bg-surface px-3 py-1.5"
          >
            <span
              className={cn(
                'text-2xl font-bold leading-tight tracking-tight',
                degreeMode
                  ? 'font-mono tabular-nums text-hint-text'
                  : 'font-display text-primary-text',
              )}
            >
              {c.label}
            </span>
            {degreeMode && (
              <span className="font-display text-ui-xs font-semibold text-fg-muted">{c.name}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
});

/* ------------------------------------------------------------------ */
/* Trang                                                               */
/* ------------------------------------------------------------------ */

function BackLink() {
  return (
    <Link
      to="/songs"
      className={cn(
        'inline-flex min-h-11 items-center gap-2 self-start rounded-md px-2 -ml-2 text-ui-sm font-medium text-fg-muted',
        'transition-colors duration-fast hover:bg-surface-elevated hover:text-fg',
        FOCUS_RING,
      )}
    >
      <ArrowLeftIcon size={18} />
      {strings.nav.songs}
    </Link>
  );
}

/**
 * Công tắc + thẻ gọn "Chất lượng tiếng đàn" khi đệm hát theo bài (T-126). Tách riêng để snapshot
 * (~4 lần/giây) không làm re-render cả trang bài hát.
 */
const SongTouchQuality = memo(function SongTouchQuality() {
  const [enabled, setEnabled] = useState(false);
  const isMidi = useSettings((s) => s.inputSource === 'midi');
  const touch = useTouchQuality(enabled);
  return (
    <div className="flex flex-col gap-3">
      <Toggle
        checked={enabled}
        onChange={setEnabled}
        label={strings.touch.title}
        description={isMidi ? strings.touch.midiOnly : strings.touch.midiOnlyHint}
        size="sm"
      />
      {enabled && isMidi && <TouchQualityCard touch={touch} compact />}
    </div>
  );
});

export function SongViewPage() {
  const { id = '' } = useParams<{ id: string }>();
  const v = useSongView(id);
  useSongViewShortcuts(v);
  // Trang bài không nhập nốt: tạm ngưng bàn phím thay đàn để D/Z/X không phát nốt lạ (BUG-015).
  useEffect(() => suspendKeyboardFallback(), []);
  const offsetLabel = formatSignedOffset(normalizeKeyOffset(v.offset));

  if (v.status !== 'ready' || !v.song) {
    const notFound = v.status === 'not-found';
    return (
      <section aria-label={strings.songs.title} className="flex flex-col gap-6">
        <BackLink />
        {notFound ? (
          <Card
            variant="muted"
            padding="lg"
            className="flex flex-col items-center gap-4 border-dashed text-center"
          >
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface-elevated text-fg-muted">
              <MusicNoteIcon size={28} />
            </span>
            <h1 className="font-display text-heading font-bold tracking-tight text-fg">
              {strings.songs.notFound}
            </h1>
            <Link
              to="/songs"
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4.5 py-2.5 text-base font-medium text-primary-fg shadow-sm',
                'transition-colors duration-fast hover:bg-primary-hover',
                FOCUS_RING,
              )}
            >
              <ArrowLeftIcon size={18} />
              {strings.nav.songs}
            </Link>
          </Card>
        ) : (
          <p role="status" className="text-body text-fg-muted">
            {strings.common.loading}
          </p>
        )}
        {v.storageError && (
          <p role="alert" className="text-ui-sm text-wrong-text">
            {strings.errors.storageFailed}
          </p>
        )}
      </section>
    );
  }

  const { song } = v;
  const degreeMode = v.chordProMode === 'degree';

  return (
    <section aria-labelledby="song-title" className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <BackLink />
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1
              id="song-title"
              className="font-display text-[clamp(2rem,4.2vw,3.25rem)] font-extrabold leading-[1.1] tracking-tight text-fg"
            >
              {song.title}
            </h1>
            {song.artist && <p className="mt-1 text-body text-fg-muted">{song.artist}</p>}
          </div>
          <div className="hidden lg:block">
            <KeyboardShortcutHint items={SHORTCUTS} compact />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-subtitle">
          <span className="text-fg-muted">
            {t(strings.songs.originalKey, { key: v.originalKeyDisplay })}
          </span>
          <strong
            role="status"
            data-testid="song-current-key"
            className="font-display font-bold text-primary-text"
          >
            {t(strings.songs.currentKey, { key: v.currentKeyDisplay })}
          </strong>
          {v.offset !== 0 && (
            <Badge
              variant="active"
              size="md"
              data-testid="song-offset"
              title={t(strings.songs.transposeBy, { n: offsetLabel })}
              className="font-mono tabular-nums"
            >
              {offsetLabel}
            </Badge>
          )}
          {v.isYourKey && (
            <Badge variant="primary" size="md" icon={<StarIcon size={15} />}>
              {strings.songs.yourKey}
            </Badge>
          )}
        </div>

        {(song.tempo !== null || song.time !== null || song.isSample) && (
          <div className="flex flex-wrap items-center gap-2 text-ui-sm text-fg-muted">
            {song.tempo !== null && (
              <Badge variant="neutral" size="sm">
                {t(strings.songs.tempo, { bpm: song.tempo })}
              </Badge>
            )}
            {song.time !== null && (
              <Badge variant="neutral" size="sm">
                {t(strings.songs.timeSignature, { ts: song.time })}
              </Badge>
            )}
            {song.isSample && (
              <>
                <Badge variant="hint" size="sm" icon={<InfoIcon size={13} />}>
                  {strings.common.sampleLyricsBadge}
                </Badge>
                <span className="text-ui-xs">{strings.songs.sampleNotice}</span>
              </>
            )}
          </div>
        )}
      </header>

      <SongToolbar v={v} />

      <ChordStrip chords={v.chords} degreeMode={degreeMode} degreeSummary={v.degreeSummary} />

      <SongTouchQuality />

      {v.parseErrors.length > 0 && (
        <ul
          role="alert"
          className="flex flex-col gap-1.5 rounded-md border border-wrong-border bg-wrong-soft p-3 text-ui-sm text-wrong-text"
        >
          {v.parseErrors.map((e, i) => (
            <li key={`${e.line}-${i}`} className="flex items-start gap-2">
              <CrossIcon size={16} className="mt-0.5 shrink-0" />
              <span>{e.message}</span>
            </li>
          ))}
        </ul>
      )}

      <Card padding="none" className="px-3 py-5 sm:px-8 sm:py-8">
        <ChordProView
          lines={v.lines}
          renderChord={v.renderChord}
          mode={v.chordProMode}
          fontScale={v.fontScale}
        />
      </Card>

      {v.storageError && (
        <p role="alert" className="text-ui-sm text-wrong-text">
          {strings.errors.storageFailed}
        </p>
      )}
    </section>
  );
}
