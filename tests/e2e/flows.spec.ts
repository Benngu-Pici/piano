/// <reference lib="dom" />
// page.evaluate / addInitScript callbacks run in the browser (tsconfig.node.json has no DOM lib).
import { expect, test, type ConsoleMessage, type Locator, type Page } from '@playwright/test';

/**
 * End-to-end flows on the styled pages (T-092: src/pages/* inside AppShell), driven by the
 * computer-keyboard MIDI fallback (A S D F G H J K = C4..C5). No Web MIDI permission is granted.
 * Texts come from src/content/strings.vi.ts (drill.*, ear.*, device.*, feedback.*, common.*,
 * theory.*, chord.*, piano.*).
 */

const IGNORED_ERRORS: readonly RegExp[] = [/requestMIDIAccess/i, /favicon\.ico/i];

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (IGNORED_ERRORS.some((re) => re.test(text))) return;
    errors.push(text);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

/** Seeds `pianoear-settings` (zustand persist) before any app script runs. */
async function seedSettings(page: Page, state: Record<string, unknown>): Promise<void> {
  await page.addInitScript((s) => {
    window.localStorage.setItem('pianoear-settings', JSON.stringify({ state: s, version: 1 }));
  }, state);
}

/** Counts rows in the IndexedDB `pianoear` / `attempts` table (raw IDB, no Dexie). */
async function countAttempts(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('pianoear');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('attempts')) {
            db.close();
            resolve(0);
            return;
          }
          const req = db.transaction('attempts', 'readonly').objectStore('attempts').count();
          req.onsuccess = () => {
            db.close();
            resolve(req.result);
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** Setup chips are toggle buttons (`aria-pressed`) inside a fieldset named by its legend. */
const chip = (group: Locator, name: string): Locator =>
  group.getByRole('button', { name, exact: true });

/**
 * Restricts the drill to C major, root position, via the setup chips. Keys = [C] comes from the
 * seeded `preferredKeys` (the "Tone" group has no accessible name — BUG-009 — so it is verified
 * indirectly: every prompt must be C). Leaves focus on the last clicked chip.
 */
async function configureCMajorRoot(page: Page): Promise<void> {
  const qualities = page.getByRole('group', { name: 'Loại hợp âm' });
  await expect(chip(qualities, 'Trưởng (C)')).toHaveAttribute('aria-pressed', 'true');
  await chip(qualities, 'Thứ (Cm)').click();
  await expect(chip(qualities, 'Thứ (Cm)')).toHaveAttribute('aria-pressed', 'false');
  await expect(qualities.locator('button[aria-pressed="true"]')).toHaveCount(1);

  const inversions = page.getByRole('group', { name: 'Thế đảo' });
  await expect(chip(inversions, 'Thế gốc')).toHaveAttribute('aria-pressed', 'true');
  await chip(inversions, 'Thế đảo 1').click();
  await chip(inversions, 'Thế đảo 2').click();
  await expect(inversions.locator('button[aria-pressed="true"]')).toHaveCount(1);
}

/** strings.chord.targetLabel + symbol: the ChordDisplay region. */
const chordPrompt = (page: Page, symbol: string): Locator =>
  page.getByRole('region', { name: `Hợp âm mục tiêu: ${symbol}`, exact: true });

/** Installs an in-page probe: time from the last `KeyG` keydown to the first ✓ feedback. */
async function installLatencyProbe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __pe: { keyAt: number; okAt: number } };
    w.__pe = { keyAt: 0, okAt: 0 };
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'KeyG') w.__pe.keyAt = performance.now();
      },
      { capture: true },
    );
    const target = document.querySelector('[data-testid="drill-feedback"]');
    if (!target) throw new Error('drill-feedback not rendered');
    new MutationObserver(() => {
      if (w.__pe.okAt === 0 && target.textContent?.includes('✓')) w.__pe.okAt = performance.now();
    }).observe(target, { childList: true, subtree: true, characterData: true });
  });
}

async function playCMajor(page: Page): Promise<void> {
  // A D G = C4 E4 G4
  await page.keyboard.down('a');
  await page.keyboard.down('d');
  await page.keyboard.down('g');
  await page.waitForTimeout(150);
  await page.keyboard.up('g');
  await page.keyboard.up('d');
  await page.keyboard.up('a');
}

/** The "Đúng" StatTile delta: strings.common.correctCount inside the score region. */
const scoreRegion = (page: Page): Locator => page.getByRole('region', { name: 'Điểm' });

test.describe('Chord Drill flow (/drill)', () => {
  test.beforeEach(async ({ page }) => {
    await seedSettings(page, { keyboardFallback: true, preferredKeys: ['C'] });
  });

  test('Enter starts, playing C E G on the keyboard fallback is graded correct < 50 ms', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto('/drill');
    await configureCMajorRoot(page);
    // Move focus off the chip (neutral spot).
    await page.getByRole('heading', { level: 1 }).click();

    await page.keyboard.press('Enter');
    const prompt = chordPrompt(page, 'C');
    await expect(prompt).toBeVisible();
    // strings.theory.inversions[0]
    await expect(prompt.getByText('gốc', { exact: true })).toBeVisible();
    const feedback = page.getByTestId('drill-feedback');
    await expect(feedback).toHaveText('Đang chờ bạn bấm…');
    // Setup panel is hidden while running.
    await expect(page.getByRole('heading', { name: 'Thiết lập bài tập' })).toBeHidden();

    await installLatencyProbe(page);
    await playCMajor(page);

    await expect(feedback).toContainText('✓ Đúng!');
    await expect(prompt).toHaveAttribute('data-status', 'correct');
    await expect(scoreRegion(page).getByText('Đúng 1/1')).toBeVisible();

    const { keyAt, okAt } = await page.evaluate(
      () => (window as unknown as { __pe: { keyAt: number; okAt: number } }).__pe,
    );
    expect(keyAt, 'KeyG keydown seen').toBeGreaterThan(0);
    expect(okAt, 'correct feedback observed').toBeGreaterThan(0);
    const latency = okAt - keyAt;
    test.info().annotations.push({ type: 'latency-ms', description: latency.toFixed(1) });
    expect(latency, `key → feedback latency ${latency.toFixed(1)} ms`).toBeLessThan(50);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('setup chips do not swallow fallback notes once the drill runs', async ({ page }) => {
    // Regression guard: focus is on the last clicked chip. Enter on a focused chip toggles the
    // chip (BUG-010 fix — page shortcuts skip interactive targets), so start with the Start
    // button; focus then moves to the practice area and fallback notes must still be graded.
    await page.goto('/drill');
    await configureCMajorRoot(page); // leaves focus on the "Thế đảo 2" chip
    await page
      .getByRole('button', { name: /Bắt đầu/ })
      .first()
      .click();
    await expect(chordPrompt(page, 'C')).toBeVisible();
    await playCMajor(page);
    await expect(page.getByTestId('drill-feedback')).toContainText('✓ Đúng!', { timeout: 2000 });
  });

  test('attempt is persisted to IndexedDB and survives reload', async ({ page }) => {
    await page.goto('/drill');
    await configureCMajorRoot(page);
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Enter');
    await expect(chordPrompt(page, 'C')).toBeVisible();
    await playCMajor(page);
    await expect(page.getByTestId('drill-feedback')).toContainText('✓');

    await expect.poll(() => countAttempts(page)).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await countAttempts(page)).toBeGreaterThan(0);
  });

  test('"Tone" key chips are exposed as a named group (BUG-009)', async ({ page }) => {
    await page.goto('/drill');
    const keys = page.getByRole('group', { name: 'Tone', exact: true });
    await expect(chip(keys, 'C')).toHaveAttribute('aria-pressed', 'true');
    await expect(keys.locator('button[aria-pressed="true"]')).toHaveCount(1);
  });

  test('Start button works with the mouse too', async ({ page }) => {
    await page.goto('/drill');
    await configureCMajorRoot(page);
    await page.getByRole('button', { name: /^Bắt đầu/ }).click();
    await expect(chordPrompt(page, 'C')).toBeVisible();
    await page.getByRole('button', { name: /^Dừng/ }).click();
    await expect(page.getByRole('heading', { name: 'Thiết lập bài tập' })).toBeVisible();
  });
});

test.describe('Nghe bậc flow (/ear)', () => {
  test('Enter starts, cadence + question play, digit answers and feedback appears', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await seedSettings(page, { keyboardFallback: true });
    await page.goto('/ear');
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Enter');

    const status = page.getByTestId('ear-status');
    await expect(status).toBeVisible();
    // Cadence (I–IV–V–I) then the target note → "Đây là bậc mấy?"
    await expect(status).toHaveText('Đây là bậc mấy?', { timeout: 15_000 });
    const degrees = page.getByRole('group', { name: 'Các bậc được hỏi' });
    await expect(degrees.getByRole('button', { name: /^bậc 3 —/ })).toBeEnabled();

    await page.keyboard.press('3');
    const feedback = page.getByTestId('ear-feedback');
    await expect(feedback).toHaveText(/^(Đúng!|Sai)/);
    await expect(feedback).toContainText('Đáp án: bậc');
    await expect(scoreRegion(page).getByText(/^Đúng [01]\/1$/)).toBeVisible();

    await expect.poll(() => countAttempts(page)).toBeGreaterThan(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('Thiết bị (/device) keyboard fallback toggle', () => {
  const toggle = (page: Page) =>
    page.getByRole('switch', { name: 'Dùng bàn phím máy tính thay đàn' });

  test('turning the fallback on lets A play C4 right away', async ({ page }) => {
    // BUG-005 regression: focus stays on the switch; keys must still reach the fallback.
    await page.goto('/device');
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.down('a');
    const piano = page.getByRole('group', { name: 'Bàn phím piano ảo' });
    await expect(piano.getByRole('button', { name: /^C4\b/, pressed: true })).toBeVisible({
      timeout: 2000,
    });
    await page.keyboard.up('a');
    await expect(piano.getByRole('button', { pressed: true })).toHaveCount(0);
  });

  test('turning the fallback on is remembered after reload', async ({ page }) => {
    // BUG-006 regression: the switch must write settings.keyboardFallback.
    await page.goto('/device');
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
  });
});
