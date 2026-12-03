/// <reference lib="dom" />
// page.evaluate / addInitScript callbacks run in the browser (tsconfig.node.json has no DOM lib).
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/**
 * S2 end-to-end flows (T-091): Chord Drill + Nghe bậc driven by the computer-keyboard MIDI
 * fallback (A S D F G H J K = C4..C5). No Web MIDI permission is granted.
 * Texts come from src/content/strings.vi.ts (drill.*, ear.*, feedback.*, common.*).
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

/**
 * Restricts the drill to C major, root position, via the setup UI
 * (keys = [C] comes from the seeded `preferredKeys`).
 */
async function configureCMajorRoot(page: Page): Promise<void> {
  const qualities = page.getByRole('group', { name: 'Loại hợp âm' });
  await expect(qualities.getByRole('checkbox', { name: 'Trưởng (C)' })).toBeChecked();
  await qualities.getByRole('checkbox', { name: 'Thứ (Cm)' }).uncheck();
  const inversions = page.getByRole('group', { name: 'Thế đảo' });
  await expect(inversions.getByRole('checkbox', { name: 'Thế gốc' })).toBeChecked();
  await inversions.getByRole('checkbox', { name: 'Thế đảo 1' }).uncheck();
  await inversions.getByRole('checkbox', { name: 'Thế đảo 2' }).uncheck();
  const keys = page.getByRole('group', { name: 'Tone', exact: true });
  await expect(keys.getByRole('checkbox', { name: 'C', exact: true })).toBeChecked();
  await expect(keys.getByRole('checkbox', { checked: true })).toHaveCount(1);
}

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
    // Move focus off the checkbox: the fallback ignores keys while an <input> is focused.
    await page.getByRole('heading', { level: 1 }).click();

    await page.keyboard.press('Enter');
    const prompt = page.getByTestId('drill-prompt');
    await expect(prompt).toHaveText('C');
    await expect(page.getByText('Thế gốc', { exact: true }).last()).toBeVisible();
    const feedback = page.getByTestId('drill-feedback');
    await expect(feedback).toHaveText('Đang chờ bạn bấm…');
    await expect(page.getByText(/Đúng 0\/0/)).toBeVisible();

    await installLatencyProbe(page);
    await playCMajor(page);

    await expect(feedback).toContainText('✓ Đúng!');
    await expect(page.getByText(/Đúng 1\/1/)).toBeVisible();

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

  test('setup checkboxes do not swallow fallback notes once the drill runs', async ({ page }) => {
    // Regression guard: focus stays on the last clicked checkbox; starting the drill disables the
    // fieldset, which must drop focus so the fallback (ignores keys on <input>) plays again.
    await page.goto('/drill');
    await configureCMajorRoot(page); // leaves focus on the "Thế đảo 2" checkbox
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('drill-prompt')).toHaveText('C');
    await playCMajor(page);
    await expect(page.getByTestId('drill-feedback')).toContainText('✓ Đúng!', { timeout: 2000 });
  });

  test('attempt is persisted to IndexedDB and survives reload', async ({ page }) => {
    await page.goto('/drill');
    await configureCMajorRoot(page);
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('drill-prompt')).toHaveText('C');
    await playCMajor(page);
    await expect(page.getByTestId('drill-feedback')).toContainText('✓');

    await expect.poll(() => countAttempts(page)).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await countAttempts(page)).toBeGreaterThan(0);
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
    await expect(page.getByRole('button', { name: '3', exact: true })).toBeEnabled();

    await page.keyboard.press('3');
    const feedback = page.getByTestId('ear-feedback');
    await expect(feedback).toHaveText(/^(✓ Đúng!|✗ Sai)/);
    await expect(feedback).toContainText('Đáp án: bậc');
    await expect(page.getByText(/Đúng [01]\/1/)).toBeVisible();

    await expect.poll(() => countAttempts(page)).toBeGreaterThan(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('Thiết bị (/device) keyboard fallback toggle', () => {
  const toggle = (page: Page) =>
    page.getByRole('checkbox', { name: /Dùng bàn phím máy tính thay đàn/ });

  test('turning the fallback on lets A play C4 right away', async ({ page }) => {
    // BUG-005: io/keyboardFallback isEditableTarget() treats the focused checkbox as a text field.
    test.fail(true, 'BUG-005 — fallback ignores keys while the toggle checkbox has focus');
    await page.goto('/device');
    await toggle(page).check();
    await page.keyboard.down('a');
    await expect(page.getByText(/Đang giữ: C4/)).toBeVisible({ timeout: 2000 });
    await page.keyboard.up('a');
  });

  test('turning the fallback on is remembered after reload', async ({ page }) => {
    // BUG-006: the toggle calls enableKeyboardFallback() directly, settings store not updated.
    test.fail(true, 'BUG-006 — toggle not persisted to pianoear-settings');
    await page.goto('/device');
    await toggle(page).check();
    await page.reload();
    await expect(toggle(page)).toBeChecked();
  });
});
