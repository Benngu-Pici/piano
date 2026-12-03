import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strings } from '@/content';
import { disableKeyboardFallback, enableKeyboardFallback } from '@/io';
import { useSettings } from '@/store/settings';
import { AppShell } from './AppShell';
import { ChordDrillPage } from './ChordDrillPage';
import { DeviceCheckPage } from './DeviceCheckPage';
import { EarDegreePage } from './EarDegreePage';
import { HomePage } from './HomePage';
import { ProgressionQuizPage } from './ProgressionQuizPage';

vi.mock('@/io/audio', () => {
  const done = Promise.resolve();
  return {
    ensureAudio: vi.fn(() => Promise.resolve()),
    loadPiano: vi.fn(),
    playNote: vi.fn(() => () => {}),
    playChord: vi.fn(() => () => {}),
    playSequence: vi.fn(() => ({ done, stop: vi.fn(), started: Promise.resolve(0) })),
    playCadence: vi.fn(() => ({ done, stop: vi.fn(), started: Promise.resolve(0) })),
    stopAll: vi.fn(),
    setVolume: vi.fn(),
    getVolume: vi.fn(() => 0.8),
    getAudioStatus: vi.fn(() => 'idle'),
    onAudioStatus: vi.fn(() => () => {}),
    getAudioContext: vi.fn(),
    getMasterOutput: vi.fn(),
  };
});

const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true } as const;

beforeEach(() => {
  useSettings.getState().reset();
  disableKeyboardFallback();
});

afterEach(() => {
  disableKeyboardFallback();
  cleanup();
});

describe('AppShell', () => {
  it('renders skip link, nav items, collapsible sidebar, and theme toggle', () => {
    render(
      <MemoryRouter initialEntries={['/drill']} future={ROUTER_FUTURE}>
        <AppShell>
          <div>Nội dung thử</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.getByText(strings.nav.skipToContent).getAttribute('href')).toBe('#main-content');
    expect(screen.getAllByText(strings.nav.drill).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(strings.nav.quiz)).not.toBeNull();

    const collapseBtn = screen.getByRole('button', { name: strings.nav.collapse });
    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: strings.nav.expand })).not.toBeNull();

    const themeButtons = screen.getAllByRole('button', { name: strings.theme.switchToLight });
    const firstThemeBtn = themeButtons[0];
    expect(firstThemeBtn).toBeDefined();
    if (firstThemeBtn) fireEvent.click(firstThemeBtn);
    expect(useSettings.getState().theme).toBe('light');
  });
});

describe('HomePage', () => {
  it('renders 3 cards linking to /drill, /ear, and /device', () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <HomePage />
      </MemoryRouter>,
    );

    const links = screen.getAllByRole('link');
    const hrefs = links.map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/drill');
    expect(hrefs).toContain('/ear');
    expect(hrefs).toContain('/device');
  });
});

describe('ChordDrillPage', () => {
  it('shows config when idle, hides config when running, and handles H shortcut vs fallback', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <ChordDrillPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(strings.drill.setupTitle)).not.toBeNull();
    // Mặc định settings keyCount = 76
    expect(container.querySelectorAll('[data-midi]').length).toBe(76);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    expect(screen.queryByText(strings.drill.setupTitle)).toBeNull();
    expect(container.querySelector('[data-status]')).not.toBeNull();

    // Khi fallback bật, phím H không bật gợi ý
    enableKeyboardFallback();
    fireEvent.keyDown(window, { code: 'KeyH' });
    expect(container.querySelector('[data-status]')?.getAttribute('data-status')).toBe('idle');

    // Khi fallback tắt, phím H bật gợi ý
    disableKeyboardFallback();
    fireEvent.keyDown(window, { code: 'KeyH' });
    expect(container.querySelector('[data-status]')?.getAttribute('data-status')).toBe('hint');

    // Esc dừng phiên → hiện lại panel cấu hình
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(screen.getByText(strings.drill.setupTitle)).not.toBeNull();
  });

  it('exposes Tone fieldset as named group, skips Enter on interactive targets, and focuses practice region on start', () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <ChordDrillPage />
      </MemoryRouter>,
    );

    // BUG-009: fieldset Tone có tên truy cập đúng nhờ <legend> là con trực tiếp
    const toneGroup = screen.getByRole('group', { name: strings.drill.keys });
    expect(toneGroup).not.toBeNull();

    // BUG-010: Enter khi focus ở nút/chip không bị shortcut toàn trang chặn
    const startBtn = screen.getByRole('button', { name: new RegExp(strings.common.start) });
    const allKeysBtn = screen.getByRole('button', { name: strings.drill.allKeys });
    allKeysBtn.focus();
    fireEvent.keyDown(allKeysBtn, { code: 'Enter' });
    expect(screen.getByText(strings.drill.setupTitle)).not.toBeNull();

    // Khi bắt đầu bài, focus chuyển về vùng tập (tabIndex=-1) để phím tắt chạy ngay
    fireEvent.click(startBtn);
    const practiceRegion = screen.getByRole('region', { name: strings.drill.prompt });
    expect(document.activeElement).toBe(practiceRegion);
    expect(practiceRegion.getAttribute('tabindex')).toBe('-1');
  });
});

describe('EarDegreePage', () => {
  it('allows switching level, displays 7 degree buttons, and grades digit answer', async () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <EarDegreePage />
      </MemoryRouter>,
    );

    const bassTab = screen.getByRole('tab', { name: strings.ear.modes.bass });
    fireEvent.click(bassTab);
    expect(bassTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    expect(screen.getByTestId('ear-status').textContent).toMatch(/I–IV–V–I/);

    for (let d = 1; d <= 7; d += 1) {
      expect(screen.getByRole('button', { name: new RegExp(`bậc ${d}`) })).not.toBeNull();
    }

    await vi.waitFor(() => {
      expect(screen.getByTestId('ear-status').textContent).toMatch(/bậc mấy/);
    });

    fireEvent.keyDown(window, { code: 'Digit3' });
    expect(screen.getByTestId('ear-feedback').textContent).toMatch(/Đáp án: bậc/);

    fireEvent.keyDown(window, { code: 'Escape' });
    expect(screen.getByRole('tab', { name: strings.ear.modes.note })).not.toBeNull();
  });

  it('exposes keys pool group, skips Space/Enter on interactive setup controls, and focuses practice region on start', () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <EarDegreePage />
      </MemoryRouter>,
    );

    // BUG-009: fieldset Các tone được hỏi có accessible name
    expect(screen.getByRole('group', { name: strings.ear.keysPool })).not.toBeNull();

    // BUG-010/011: Enter/Space trên nút/switch không bị shortcut toàn trang gọi preventDefault
    const autoNextSwitch = screen.getByRole('switch', { name: strings.ear.autoNext });
    autoNextSwitch.focus();
    const spaceEvent = new KeyboardEvent('keydown', {
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    autoNextSwitch.dispatchEvent(spaceEvent);
    expect(spaceEvent.defaultPrevented).toBe(false);

    const enterEvent = new KeyboardEvent('keydown', {
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    autoNextSwitch.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(false);

    // Khi bắt đầu bài, focus chuyển về vùng tập (tabIndex=-1)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    const practiceRegion = screen.getByRole('region', { name: strings.ear.title });
    expect(document.activeElement).toBe(practiceRegion);
    expect(practiceRegion.getAttribute('tabindex')).toBe('-1');
  });
});

describe('DeviceCheckPage', () => {
  it('renders MIDI section, keyboard, audio controls, and KEYBOARD_MAP chart', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <DeviceCheckPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(strings.device.title)).not.toBeNull();
    expect(screen.getByText(strings.device.midiSection)).not.toBeNull();
    expect(screen.getByText(strings.device.audioSection)).not.toBeNull();
    expect(container.querySelectorAll('[data-midi]').length).toBe(76);
    expect(screen.getByText(strings.device.testChord)).not.toBeNull();
    expect(screen.getByText(strings.device.cadenceMajor)).not.toBeNull();
  });
});

describe('ProgressionQuizPage', () => {
  it('renders setup with named groups, no <main>, and shows option cards + focus on start', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <ProgressionQuizPage />
      </MemoryRouter>,
    );

    // BUG-008: trang không tự render <main> (AppShell đã có)
    expect(container.querySelector('main')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: strings.quiz.title })).not.toBeNull();

    // BUG-009: fieldset có <legend> con trực tiếp → group có tên
    expect(screen.getByRole('group', { name: strings.quiz.progressionsLabel })).not.toBeNull();
    expect(screen.getByRole('group', { name: strings.quiz.keysPool })).not.toBeNull();
    expect(screen.getByRole('group', { name: strings.quiz.questionCount })).not.toBeNull();
    expect(screen.getByRole('group', { name: strings.quiz.choicesCount })).not.toBeNull();
    expect(screen.getByRole('tab', { name: strings.quiz.answerModes.play })).not.toBeNull();
    expect(screen.getByRole('switch', { name: strings.quiz.playBassToggle })).not.toBeNull();

    // Chip tone có aria-pressed
    const keyGroup = screen.getByRole('group', { name: strings.quiz.keysPool });
    expect(keyGroup.querySelectorAll('button[aria-pressed]').length).toBeGreaterThanOrEqual(12);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    expect(screen.queryByRole('group', { name: strings.quiz.keysPool })).toBeNull();

    const practiceRegion = screen.getByRole('region', { name: strings.quiz.title });
    expect(document.activeElement).toBe(practiceRegion);

    const options = screen.getByRole('group', { name: strings.quiz.answerModes.choice });
    expect(options.querySelectorAll('button').length).toBe(4);

    fireEvent.keyDown(window, { code: 'Digit1' });
    expect(screen.getByTestId('quiz-reveal').textContent).toMatch(/Ở tone/);

    fireEvent.keyDown(window, { code: 'Escape' });
    expect(screen.getByRole('group', { name: strings.quiz.keysPool })).not.toBeNull();
  });
});
