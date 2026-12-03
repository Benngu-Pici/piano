import { expect, test } from '@playwright/test';

/**
 * Keyboard-only usability on the styled pages (T-092). Known bugs are marked `test.fail` with
 * their BUG id so the suite turns red (unexpected pass) once they are fixed — then drop the mark.
 * Texts come from src/content/strings.vi.ts (nav.*, ear.*, drill.*, device.*).
 */

test.describe('keyboard-only', () => {
  test('/drill: Space toggles a focused setup chip', async ({ page }) => {
    await page.goto('/drill');
    const minor = page.getByRole('group', { name: 'Loại hợp âm' }).getByRole('button', {
      name: 'Thứ (Cm)',
      exact: true,
    });
    await expect(minor).toHaveAttribute('aria-pressed', 'true');
    await minor.focus();
    await page.keyboard.press('Space');
    await expect(minor).toHaveAttribute('aria-pressed', 'false');
  });

  for (const path of ['/drill', '/ear'] as const) {
    test(`${path}: Enter on a focused nav link navigates (BUG-010)`, async ({ page }) => {
      test.fail(true, 'BUG-010: page-level Enter shortcut preventDefaults Enter on links/buttons');
      await page.goto(path);
      const target = path === '/drill' ? 'Nghe bậc' : 'Chord Drill';
      await page
        .getByRole('navigation', { name: 'Menu' })
        .first()
        .getByRole('link', { name: target, exact: true })
        .focus();
      await page.keyboard.press('Enter');
      await expect(page).not.toHaveURL(new RegExp(`${path}$`), { timeout: 2000 });
    });
  }

  test('/ear: Space toggles a focused setup chip and switch (BUG-011)', async ({ page }) => {
    test.fail(true, 'BUG-011: page-level Space = replay swallows Space on setup controls');
    await page.goto('/ear');
    const degree2 = page
      .getByRole('group', { name: 'Các bậc được hỏi' })
      .getByRole('button', { name: /^2 · / });
    await expect(degree2).toHaveAttribute('aria-pressed', 'true');
    await degree2.focus();
    await page.keyboard.press('Space');
    await expect(degree2).toHaveAttribute('aria-pressed', 'false', { timeout: 2000 });

    const autoNext = page.getByRole('switch', { name: 'Tự sang câu tiếp khi trả lời đúng' });
    await expect(autoNext).toHaveAttribute('aria-checked', 'true');
    await autoNext.focus();
    await page.keyboard.press('Space');
    await expect(autoNext).toHaveAttribute('aria-checked', 'false', { timeout: 2000 });
  });

  test('/ear: "keys pool" chips are exposed as a named group (BUG-009)', async ({ page }) => {
    test.fail(true, 'BUG-009: <legend> nested in a <div>, fieldset has no accessible name');
    await page.goto('/ear');
    await expect(page.getByRole('group', { name: 'Các tone được hỏi' })).toBeVisible({
      timeout: 2000,
    });
  });

  test('/device: fallback switch reachable within 40 Tab presses (BUG-012)', async ({ page }) => {
    test.fail(true, 'BUG-012: every virtual piano key is a tab stop (61+ before the switch)');
    await page.goto('/device');
    await page.getByRole('heading', { level: 1 }).click();
    const sw = page.getByRole('switch', { name: 'Dùng bàn phím máy tính thay đàn' });
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await sw.evaluate((el) => el === el.ownerDocument.activeElement);
    }
    expect(reached).toBe(true);
  });
});
