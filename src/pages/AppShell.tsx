import { memo, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { strings, t } from '@/content';
import { useMidiInput } from '@/io';
import { useSettings } from '@/store/settings';
import {
  Badge,
  BookOpenIcon,
  EarIcon,
  HomeIcon,
  LayersIcon,
  MetronomeIcon,
  MoonIcon,
  MusicNoteIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PianoKeysIcon,
  PlugIcon,
  SettingsIcon,
  SunIcon,
} from '@/ui';
import { cn } from '@/ui/cn';
import { InputSourceSelect } from './InputSourceSelect';

export interface AppShellProps {
  children: ReactNode;
  /** Cho phép override route active khi xem trước từ trang gallery `/ui`. */
  previewPath?: string;
}

interface NavItemConfig {
  to: string;
  label: string;
  icon: (size: number) => ReactNode;
  end?: boolean;
  disabled?: boolean;
  /** Có trong bottom nav mobile. */
  mobile?: boolean;
}

const ACTIVE_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/', label: strings.nav.home, icon: (s) => <HomeIcon size={s} />, end: true, mobile: true },
  { to: '/today', label: strings.today.title, icon: (s) => <BookOpenIcon size={s} /> },
  { to: '/lessons', label: strings.nav.lessons, icon: (s) => <BookOpenIcon size={s} /> },
  { to: '/drill', label: strings.nav.drill, icon: (s) => <PianoKeysIcon size={s} />, mobile: true },
  { to: '/ear', label: strings.nav.ear, icon: (s) => <EarIcon size={s} />, mobile: true },
  { to: '/quiz', label: strings.nav.quiz, icon: (s) => <LayersIcon size={s} />, mobile: true },
  { to: '/melody', label: strings.melody.title, icon: (s) => <MusicNoteIcon size={s} /> },
  { to: '/checkpoint', label: strings.checkpoint.title, icon: (s) => <LayersIcon size={s} /> },
  { to: '/protocol', label: strings.protocol.title, icon: (s) => <MetronomeIcon size={s} /> },
  { to: '/songs', label: strings.nav.songs, icon: (s) => <MusicNoteIcon size={s} />, mobile: true },
  // Mobile: "Thiết bị" mở qua chỉ báo MIDI trên thanh trên (đã là link tới /device).
  { to: '/device', label: strings.nav.device, icon: (s) => <PlugIcon size={s} /> },
  { to: '/settings', label: strings.nav.settings, icon: (s) => <SettingsIcon size={s} /> },
];

/** 5 mục cho bottom nav mobile (tập hằng ngày); Thiết bị vào từ chỉ báo MIDI. */
const MOBILE_NAV_ITEMS: readonly NavItemConfig[] = ACTIVE_NAV_ITEMS.filter((i) => i.mobile);

const UPCOMING_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    to: '/rhythm',
    label: strings.nav.rhythm,
    icon: (s) => <MetronomeIcon size={s} />,
    disabled: true,
  },
  { to: '/log', label: strings.nav.log, icon: (s) => <BookOpenIcon size={s} />, disabled: true },
];

/**
 * Trạng thái MIDI thu gọn — tách riêng với `trackNotes: false` để AppShell không re-render
 * theo từng sự kiện nốt MIDI.
 */
const MidiStatusIndicator = memo(function MidiStatusIndicator({
  collapsed = false,
  compact = false,
}: {
  collapsed?: boolean;
  compact?: boolean;
}) {
  const midi = useMidiInput({ trackNotes: false });
  const connected = midi.status === 'ready' && midi.inputs.length > 0;
  const deviceLabel = connected
    ? t(strings.device.statusConnected, {
        name: midi.inputs.find((i) => i.id === midi.selectedId)?.name ?? midi.inputs[0]?.name ?? '',
      })
    : midi.status === 'ready'
      ? strings.device.statusNoDevice
      : strings.device.statusIdle;

  const shortText = connected ? strings.nav.midiConnected : strings.nav.midiDisconnected;

  return (
    <Link
      to="/device"
      title={deviceLabel}
      aria-label={deviceLabel}
      className={cn(
        'inline-flex items-center rounded-md border transition-colors duration-fast',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        connected
          ? 'border-correct-border bg-correct-soft text-correct-text'
          : 'border-border bg-surface-muted text-fg-muted hover:border-border-strong hover:text-fg',
        collapsed
          ? 'h-11 w-11 justify-center p-0'
          : compact
            ? 'min-h-9 gap-1.5 px-2.5 py-1 text-ui-xs font-medium'
            : 'min-h-11 w-full gap-2.5 px-3 py-2 text-ui-sm font-medium',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex h-2.5 w-2.5 shrink-0 rounded-full',
          connected ? 'bg-correct' : 'bg-fg-subtle',
        )}
      />
      {!collapsed && (
        <span className="truncate">
          {compact ? shortText : connected ? (midi.inputs[0]?.name ?? shortText) : shortText}
        </span>
      )}
    </Link>
  );
});

const ThemeToggleButton = memo(function ThemeToggleButton({
  collapsed = false,
  compact = false,
}: {
  collapsed?: boolean;
  compact?: boolean;
}) {
  const theme = useSettings((s) => s.theme);
  const toggleTheme = useSettings((s) => s.toggleTheme);
  const isDark = theme === 'dark';
  const ariaLabel = isDark ? strings.theme.switchToLight : strings.theme.switchToDark;
  const label = isDark ? strings.theme.dark : strings.theme.light;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-md border border-border bg-surface-elevated text-fg cursor-pointer',
        'hover:border-border-strong hover:bg-surface-muted transition-colors duration-fast',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        collapsed || compact
          ? 'h-11 w-11 justify-center p-0'
          : 'min-h-11 w-full justify-between px-3 py-2 text-ui-sm font-medium',
      )}
    >
      <span className="inline-flex items-center gap-2.5">
        {isDark ? <MoonIcon size={18} /> : <SunIcon size={18} />}
        {!collapsed && !compact && <span>{label}</span>}
      </span>
      {!collapsed && !compact && (
        <span className="text-ui-xs text-fg-muted">
          {isDark ? strings.theme.light : strings.theme.dark}
        </span>
      )}
    </button>
  );
});

export function AppShell({ children, previewPath }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex min-h-dvh w-full bg-bg text-fg">
      {/* Skip-to-content link (WCAG 2.2) */}
      <a
        href="#main-content"
        className={cn(
          'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50',
          'focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:text-ui-sm focus:font-semibold focus:text-primary-fg focus:shadow-lg',
          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-bg',
        )}
      >
        {strings.nav.skipToContent}
      </a>

      {/* Desktop Sidebar (thu gọn được khi tập; rail kéo hết chiều cao trang, aside sticky full viewport h-dvh) */}
      <div
        className={cn(
          'hidden md:block md:shrink-0 border-r border-border bg-surface transition-[width] duration-fast',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        <aside
          aria-label={strings.nav.menu}
          className="sticky top-0 flex h-dvh flex-col overflow-hidden"
        >
          {/* Brand + nút thu gọn */}
          <div
            className={cn(
              'flex items-center border-b border-border px-3 py-4',
              collapsed ? 'flex-col gap-3' : 'justify-between gap-2 px-4',
            )}
          >
            <Link
              to="/"
              className={cn(
                'flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                !collapsed && 'min-w-0 flex-1',
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary font-display text-lg font-bold text-primary-fg shadow-sm"
              >
                PE
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block font-display text-lg font-bold tracking-tight text-fg leading-tight">
                    {strings.app.name}
                  </span>
                  <span className="block truncate text-ui-xs text-fg-muted">
                    {strings.app.tagline}
                  </span>
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? strings.nav.expand : strings.nav.collapse}
              aria-expanded={!collapsed}
              title={collapsed ? strings.nav.expand : strings.nav.collapse}
              className={cn(
                'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-fg-muted cursor-pointer',
                'hover:bg-surface-elevated hover:text-fg transition-colors duration-fast',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              {collapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
            </button>
          </div>

          {/* Navigation links */}
          <nav
            aria-label={strings.nav.menu}
            className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4"
          >
            {ACTIVE_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={({ isActive }) => {
                  const active = previewPath ? previewPath === item.to : isActive;
                  return cn(
                    'flex min-h-11 items-center rounded-md text-ui-sm font-medium transition-colors duration-fast',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                    active
                      ? 'bg-primary-soft text-primary-text border border-primary-border font-semibold'
                      : 'text-fg-muted border border-transparent hover:bg-surface-elevated hover:text-fg',
                  );
                }}
              >
                <span className="inline-flex shrink-0">{item.icon(20)}</span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            ))}

            {/* Divider + mục sắp có */}
            <div className="my-2 border-t border-border" role="separator" />

            {UPCOMING_NAV_ITEMS.map((item) => (
              <div
                key={item.to}
                aria-disabled="true"
                title={`${item.label} — ${strings.nav.comingSoon}`}
                className={cn(
                  'flex min-h-10 items-center rounded-md text-ui-sm text-fg-subtle opacity-65 select-none cursor-not-allowed',
                  collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3',
                )}
              >
                <span className="inline-flex min-w-0 items-center gap-3">
                  <span className="inline-flex shrink-0">{item.icon(18)}</span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && (
                  <Badge variant="neutral" size="sm" className="text-[11px] px-2 py-0">
                    {strings.nav.comingSoon}
                  </Badge>
                )}
              </div>
            ))}
          </nav>

          {/* Sidebar Footer: MIDI status + Theme toggle */}
          <div
            className={cn(
              'flex flex-col gap-2.5 border-t border-border p-3',
              collapsed && 'items-center',
            )}
          >
            <MidiStatusIndicator collapsed={collapsed} />
            {!collapsed && <InputSourceSelect compact />}
            <ThemeToggleButton collapsed={collapsed} />
          </div>
        </aside>
      </div>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur-md md:hidden">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary font-display text-base font-bold text-primary-fg"
            >
              PE
            </span>
            <span className="hidden font-display text-lg font-bold tracking-tight text-fg min-[375px]:inline">
              {strings.app.name}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <InputSourceSelect compact />
            <MidiStatusIndicator collapsed />
            <ThemeToggleButton compact />
          </div>
        </header>

        {/* Main Content (scroll-padding tránh bị sticky header/bottom nav che focus) */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 scroll-pt-16 scroll-pb-24 px-4 py-5 pb-24 focus:outline-none sm:px-6 md:py-8 md:pb-10 lg:px-8"
        >
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={strings.nav.menu}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/96 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = previewPath ? previewPath === item.to : isActive;
                  return cn(
                    'flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium transition-colors duration-fast',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    active ? 'text-primary-text font-semibold' : 'text-fg-muted hover:text-fg',
                  );
                }}
              >
                {({ isActive }) => {
                  const active = previewPath ? previewPath === item.to : isActive;
                  return (
                    <>
                      <span
                        className={cn(
                          'inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-fast',
                          active && 'bg-primary-soft',
                        )}
                      >
                        {item.icon(20)}
                      </span>
                      <span className="truncate max-w-full leading-none">{item.label}</span>
                    </>
                  );
                }}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
