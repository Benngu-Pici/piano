import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strings, t } from '@/content';
import { db } from '@/db/db';
import {
  disableKeyboardFallback,
  enableKeyboardFallback,
  ensureAudio,
  midiBus,
  playNote,
} from '@/io';
import { useSettings } from '@/store/settings';
import { AppShell } from './AppShell';
import { ChordDrillPage } from './ChordDrillPage';
import { DeviceCheckPage } from './DeviceCheckPage';
import { EarDegreePage } from './EarDegreePage';
import { HomePage } from './HomePage';
import { MelodyEchoPage } from './MelodyEchoPage';
import { ProgressionQuizPage } from './ProgressionQuizPage';
import { SongsPage } from './SongsPage';
import { SongViewPage } from './SongViewPage';
import { TODO_PAGE_STRINGS } from './pageUtils';

const TODO_ROUND_RESULT = TODO_PAGE_STRINGS.melodyRoundResult;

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
    // Đố vòng + Kho bài đã mở: là link ở cả sidebar lẫn bottom nav mobile
    const quizLinks = screen.getAllByRole('link', { name: strings.nav.quiz });
    expect(quizLinks.length).toBe(2);
    expect(quizLinks.every((l) => l.getAttribute('href') === '/quiz')).toBe(true);
    expect(screen.getAllByRole('link', { name: strings.nav.songs }).length).toBe(2);
    expect(screen.getByRole('link', { name: strings.nav.settings }).getAttribute('href')).toBe(
      '/settings',
    );
    expect(screen.getAllByText(strings.nav.comingSoon).length).toBe(2);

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

describe('SongsPage', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
  });

  const renderSongs = () =>
    render(
      <MemoryRouter initialEntries={['/songs']} future={ROUTER_FUTURE}>
        <SongsPage />
      </MemoryRouter>,
    );

  it('lists samples as links, shows empty state, adds with live validation, then deletes with confirm', async () => {
    const { container } = renderSongs();
    expect(container.querySelector('main')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: strings.songs.title })).not.toBeNull();

    await waitFor(() => expect(screen.getAllByTestId('song-card')).toHaveLength(3));
    expect(screen.getByText(strings.songs.sampleNotice)).not.toBeNull();
    expect(screen.getByText(strings.songs.empty)).not.toBeNull();
    const sampleLink = screen.getByRole('link', {
      name: `${strings.songs.openSong}: Chiều phố nhỏ (lời mẫu)`,
    });
    expect(sampleLink.getAttribute('href')).toBe('/songs/mau-chieu-pho-nho');

    const addButtons = screen.getAllByRole('button', { name: strings.songs.addSong });
    const firstAdd = addButtons[0];
    if (!firstAdd) throw new Error('no add button');
    fireEvent.click(firstAdd);

    const dialog = screen.getByRole('dialog', { name: strings.songs.addSong });
    const textarea = within(dialog).getByLabelText(strings.songs.chordproLabel);
    const save = within(dialog).getByRole('button', { name: strings.common.save });
    // Hợp âm lạ = cảnh báo (không chặn lưu); thiếu "]" = lỗi (chặn lưu).
    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Hx]hai' },
    });
    const warnings = screen.getByTestId('song-editor-errors');
    expect(warnings.textContent).toContain(
      t(strings.songs.parseWarning, {
        line: 3,
        reason: t(strings.songs.reasonUnknownChord, { text: 'Hx' }),
      }),
    );
    expect(warnings.querySelector('[data-severity="warning"]')).not.toBeNull();
    expect(save).toHaveProperty('disabled', false);
    expect(textarea.getAttribute('aria-invalid')).toBe('false');

    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Em hai' },
    });
    const errors = screen.getByTestId('song-editor-errors');
    expect(errors.querySelector('[data-severity="error"]')).not.toBeNull();
    expect(errors.textContent).toContain(
      t(strings.songs.parseError, { line: 3, reason: strings.songs.reasonUnclosedBracket }),
    );
    expect(save).toHaveProperty('disabled', true);
    expect(textarea.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Em]hai [C]ba [D]bốn' },
    });
    expect(screen.queryByTestId('song-editor-errors')).toBeNull();
    expect(screen.getByTestId('song-editor-key').textContent).toBe(
      t(strings.songs.detectedKey, { key: 'G' }),
    );
    fireEvent.click(save);

    await waitFor(() => expect(screen.getAllByTestId('song-card')).toHaveLength(4));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(strings.songs.empty)).toBeNull();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bai rieng' } });
    expect(screen.getAllByTestId('song-card')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'khong co bai nay' } });
    expect(screen.queryAllByTestId('song-card')).toHaveLength(0);
    expect(
      screen.getByText(t(strings.songs.noResults, { query: 'khong co bai nay' })),
    ).not.toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: `${strings.common.delete}: Bài riêng` }));
    const confirm = screen.getByRole('dialog', { name: strings.songs.deleteSong });
    expect(confirm.textContent).toMatch(/Bài riêng/);
    fireEvent.click(within(confirm).getByRole('button', { name: strings.common.delete }));
    await waitFor(() => expect(screen.getAllByTestId('song-card')).toHaveLength(3));
    expect(await db.songs.count()).toBe(0);
  });

  it('asks before discarding a changed draft on Esc / X, closes directly when unchanged (BUG-017)', async () => {
    renderSongs();
    await waitFor(() => expect(screen.getAllByTestId('song-card')).toHaveLength(3));
    const openAdd = () => {
      const add = screen.getAllByRole('button', { name: strings.songs.addSong })[0];
      if (!add) throw new Error('no add button');
      fireEvent.click(add);
      return screen.getByRole('dialog', { name: strings.songs.addSong });
    };

    // Không đổi gì → Esc đóng ngay.
    openAdd();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Đã gõ → Esc hỏi; "Quay lại" giữ nguyên nháp.
    let dialog = openAdd();
    fireEvent.change(within(dialog).getByLabelText(strings.songs.chordproLabel), {
      target: { value: '{title: Nháp}\n[C]Một' },
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    let confirm = screen.getByRole('dialog', { name: strings.songs.discardTitle });
    fireEvent.click(within(confirm).getByRole('button', { name: strings.common.back }));
    expect(screen.queryByRole('dialog', { name: strings.songs.discardTitle })).toBeNull();
    dialog = screen.getByRole('dialog', { name: strings.songs.addSong });
    expect(
      (within(dialog).getByLabelText(strings.songs.chordproLabel) as HTMLTextAreaElement).value,
    ).toMatch(/Nháp/);

    // Nút X → hỏi; xác nhận bỏ → đóng editor.
    fireEvent.click(within(dialog).getByRole('button', { name: strings.common.close }));
    confirm = screen.getByRole('dialog', { name: strings.songs.discardTitle });
    fireEvent.click(within(confirm).getByRole('button', { name: strings.songs.discardConfirm }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('SongViewPage', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
  });

  const renderView = (id: string) =>
    render(
      <MemoryRouter initialEntries={[`/songs/${id}`]} future={ROUTER_FUTURE}>
        <Routes>
          <Route path="/songs/:id" element={<SongViewPage />} />
        </Routes>
      </MemoryRouter>,
    );

  it('transposes with buttons and +/- keys (also from toolbar buttons), toggles degree with D, sets font scale and your key', async () => {
    const { container } = renderView('mau-chieu-pho-nho');
    expect(container.querySelector('main')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('song-current-key').textContent).toBe(
        t(strings.songs.currentKey, { key: 'C' }),
      ),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Chiều phố nhỏ (lời mẫu)' }),
    ).not.toBeNull();
    expect(container.querySelector('[data-component="chordpro-view"]')).not.toBeNull();

    const up = screen.getByRole('button', { name: strings.songs.transposeUpLabel });
    fireEvent.click(up);
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/D♭$/);
    // Focus đang ở nút trong thanh công cụ: + vẫn dời tone
    fireEvent.keyDown(up, { key: '+', code: 'Equal' });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/D$/);
    expect(screen.getByTestId('song-offset').textContent).toBe('+2');
    // Ô chọn tone: phím tắt bị bỏ qua
    fireEvent.keyDown(screen.getByTestId('song-key-select'), { key: '-', code: 'Minus' });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/D$/);
    fireEvent.keyDown(window, { key: '-', code: 'Minus' });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/D♭$/);

    fireEvent.change(screen.getByTestId('song-key-select'), { target: { value: '0' } });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/C$/);
    expect(screen.queryByTestId('song-offset')).toBeNull();

    // D: tên ↔ bậc
    const degreeBtn = screen.getByRole('button', { name: strings.songs.labelModeDegree });
    expect(degreeBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.keyDown(window, { key: 'd', code: 'KeyD' });
    expect(degreeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(
      container.querySelector('[data-component="chordpro-view"]')?.getAttribute('data-mode'),
    ).toBe('degree');
    expect(screen.getByTestId('song-degrees').textContent).not.toBe('');

    fireEvent.click(
      screen.getByRole('button', {
        name: `${strings.songs.fontScale} ${t(strings.common.percent, { n: 150 })}`,
      }),
    );
    expect(
      container.querySelector('[data-component="chordpro-view"]')?.getAttribute('data-font-scale'),
    ).toBe('1.5');

    fireEvent.click(up);
    fireEvent.click(up);
    fireEvent.click(screen.getByRole('button', { name: /^Lưu tone D cho/ }));
    expect(screen.getByTestId('song-your-key').textContent).toMatch(/D$/);
    fireEvent.click(screen.getByRole('button', { name: strings.songs.resetKey }));
    expect(
      screen.getByRole('button', { name: `${strings.songs.applyYourKey} (D)` }),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings.songs.clearYourKey }));
    expect(screen.queryByRole('button', { name: strings.songs.clearYourKey })).toBeNull();
  });

  it('shows not-found state with a link back to the library', async () => {
    renderView('khong-co-bai');
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: strings.songs.notFound }),
      ).not.toBeNull(),
    );
    const backLinks = screen.getAllByRole('link', { name: strings.nav.songs });
    expect(backLinks.every((l) => l.getAttribute('href') === '/songs')).toBe(true);
  });
});

/** Gửi một hợp âm qua bus (nguồn bàn phím máy tính) rồi nhả. */
function playChordOnBus(notes: readonly number[]) {
  act(() => {
    for (const note of notes) {
      midiBus.emit({
        type: 'noteon',
        note,
        velocity: 80,
        time: performance.now(),
        source: 'keyboard',
      });
    }
  });
  act(() => {
    for (const note of notes) {
      midiBus.emit({
        type: 'noteoff',
        note,
        velocity: 0,
        time: performance.now(),
        source: 'keyboard',
      });
    }
  });
}

function hintKeys(container: HTMLElement): number[] {
  return [...container.querySelectorAll('[data-midi][data-state="hint"]')]
    .map((el) => Number(el.getAttribute('data-midi')))
    .sort((a, b) => a - b);
}

describe('T-127 luồng mới', () => {
  it('ChordDrill nối hợp âm: hiện dãy bước, hợp âm đang đàn và verdict sau mỗi lần đổi', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <ChordDrillPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: t(strings.voiceLeading.lengthValue, { n: 2 }) }),
    );
    // Loại hợp âm / thế đảo bị bỏ qua khi nối hợp âm
    expect(
      (screen.getByRole('group', { name: strings.drill.qualities }) as HTMLFieldSetElement)
        .disabled,
    ).toBe(true);
    expect(
      screen.getByRole('switch', { name: new RegExp(`^${strings.touch.title}`) }),
    ).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    const strip = screen.getByTestId('drill-sequence');
    const steps = strip.querySelectorAll('li');
    expect(steps.length).toBe(2);
    expect(steps[0]?.getAttribute('aria-current')).toBe('step');
    expect(
      screen.getByText(t(strings.voiceLeading.stepOf, { current: 1, total: 2 })),
    ).not.toBeNull();

    // Hợp âm 1: bật gợi ý, đàn đúng các nốt gợi ý
    fireEvent.keyDown(window, { code: 'KeyH' });
    const first = hintKeys(container);
    expect(first.length).toBeGreaterThanOrEqual(3);
    playChordOnBus(first);
    expect(
      screen.getByTestId('drill-sequence').querySelectorAll('li')[1]?.getAttribute('aria-current'),
    ).toBe('step');

    // Hợp âm 2: gợi ý thế bấm mượt nhất → verdict "Mượt"
    fireEvent.keyDown(window, { code: 'KeyH' });
    expect(screen.getByTestId('drill-feedback').textContent).toContain(
      strings.voiceLeading.suggestion,
    );
    const second = hintKeys(container);
    expect(second.length).toBeGreaterThanOrEqual(3);
    playChordOnBus(second);

    const results = screen.getByTestId('drill-sequence-results');
    expect(results.textContent).toContain(strings.voiceLeading.verdict.smooth);
  });

  it('EarDegree giọng thứ: hiện câu kết i–iv–V7–i và ghi chú cadenceHint', () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <EarDegreePage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('tab', { name: strings.minor.minorKey }));
    fireEvent.click(screen.getByRole('button', { name: strings.minor.harmonic }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));

    const cadence = screen.getByTestId('ear-cadence');
    expect(cadence.querySelectorAll('li').length).toBe(4);
    expect(cadence.getAttribute('aria-label')).toBe(strings.minor.cadence);
    expect(screen.getByText(new RegExp(strings.minor.cadenceHint))).not.toBeNull();
    // Thứ hòa âm: nút bậc 7 là nốt dẫn ♯7
    expect(screen.getByText('♯7')).not.toBeNull();
  });

  it('ProgressionQuiz vòng thứ: chọn giọng thứ, đáp án có thẻ "thứ" và La Mã thứ', () => {
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <ProgressionQuizPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('tab', { name: strings.minor.minorKey }));
    const chips = screen.getByRole('group', { name: strings.quiz.progressionsLabel });
    const chipLabels = [...chips.querySelectorAll('button[aria-pressed]')]
      .filter((b) => b.textContent !== strings.common.all)
      .map((b) => b.textContent);
    expect(chipLabels.length).toBeGreaterThanOrEqual(2);
    expect(chipLabels.every((label) => label?.includes(strings.minor.minorTag))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.common.start) }));
    const options = screen.getByRole('group', { name: strings.quiz.answerModes.choice });
    expect(within(options).getAllByTestId('minor-tag').length).toBe(
      options.querySelectorAll('button').length,
    );

    fireEvent.keyDown(window, { code: 'Digit1' });
    expect(screen.getByTestId('quiz-reveal-roman').textContent).toMatch(/^thứi/);
  });

  it('MelodyEcho tiết tấu: chấm từng nốt, hiện sớm/muộn', async () => {
    useSettings.setState({ inputSource: 'keyboard' });
    vi.mocked(playNote).mockClear();
    vi.mocked(ensureAudio).mockResolvedValueOnce({
      state: 'running',
      currentTime: 0,
    } as unknown as AudioContext);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      render(
        <MemoryRouter future={ROUTER_FUTURE}>
          <MelodyEchoPage />
        </MemoryRouter>,
      );
      fireEvent.change(screen.getByLabelText(strings.rhythm.rhythmLevelsLabel), {
        target: { value: 'r1' },
      });
      fireEvent.click(screen.getByRole('button', { name: strings.today.start }));
      await act(async () => {
        await Promise.resolve();
      });
      const scheduled = vi
        .mocked(playNote)
        .mock.calls.map(([midi, , opts]) => ({ midi, time: opts?.time ?? 0 }));
      expect(scheduled.length).toBeGreaterThanOrEqual(3);
      await act(async () => {
        vi.advanceTimersByTime(30_000);
        await Promise.resolve();
      });
      expect(screen.getByText(strings.melody.yourTurn)).not.toBeNull();

      // Đúng cao độ, nốt cuối muộn hẳn 0,4 phách (90 BPM)
      const base = 10_000;
      act(() => {
        scheduled.forEach(({ midi, time }, i) => {
          const late = i === scheduled.length - 1 ? 0.4 * (60_000 / 90) : 0;
          midiBus.emit({
            type: 'noteon',
            note: midi,
            velocity: 80,
            time: base + time * 1000 + late,
            source: 'keyboard',
          });
        });
      });
      fireEvent.click(screen.getByRole('button', { name: 'Chấm câu' }));

      const results = screen.getByTestId('melody-note-results');
      const verdicts = [...results.querySelectorAll('[data-verdict]')].map((el) =>
        el.getAttribute('data-verdict'),
      );
      expect(verdicts.length).toBe(scheduled.length);
      expect(verdicts.at(-1)).toBe('late');
      expect(results.textContent).toContain(strings.rhythm.lateShort);
      expect(results.textContent).toMatch(/Đúng nhịp \d+\/\d+ nốt/);
      expect(screen.getByText(TODO_ROUND_RESULT)).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
