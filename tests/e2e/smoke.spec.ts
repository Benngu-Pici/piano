import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/**
 * Route-driven smoke test. Add a route here when its page lands in src/App.tsx;
 * set `ready: false` for routes that are planned but not wired yet (runs as test.fixme).
 */
interface RouteCase {
  path: string;
  /** Text (or regex) that must be visible once the page has rendered. */
  expectText: RegExp;
  ready: boolean;
  /** Exercise the computer-keyboard MIDI fallback on this page. */
  keyboardFallback?: boolean;
}

const ROUTES: readonly RouteCase[] = [
  { path: '/', expectText: /PianoEar/i, ready: true },
  { path: '/drill', expectText: /hợp âm/i, ready: false, keyboardFallback: true },
  { path: '/ear', expectText: /bậc|nghe/i, ready: false, keyboardFallback: true },
  { path: '/device', expectText: /thiết bị/i, ready: false, keyboardFallback: true },
];

/** Console noise that is not an app bug (e.g. Web MIDI unavailable in headless). */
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

/** White keys of the computer-keyboard fallback: A S D F G H J K = C4..C5. */
const WHITE_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k'] as const;

for (const route of ROUTES) {
  test.describe(`route ${route.path}`, () => {
    if (!route.ready) test.fixme(true, `${route.path} not in src/App.tsx yet (S2)`);

    test('renders without console errors', async ({ page }) => {
      const errors = collectErrors(page);
      const res = await page.goto(route.path);
      expect(res?.ok(), `HTTP status for ${route.path}`).toBeTruthy();
      await expect(page.locator('#root')).not.toBeEmpty();
      await expect(page.getByText(route.expectText).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(errors, errors.join('\n')).toEqual([]);
    });

    if (route.keyboardFallback) {
      test('accepts computer-keyboard fallback notes without errors', async ({ page }) => {
        const errors = collectErrors(page);
        await page.goto(route.path);
        await page.locator('body').click();
        // C major triad A+D+G, then a white-key scale.
        await page.keyboard.down('a');
        await page.keyboard.down('d');
        await page.keyboard.down('g');
        await page.waitForTimeout(200);
        for (const k of ['a', 'd', 'g']) await page.keyboard.up(k);
        for (const k of WHITE_KEYS) await page.keyboard.press(k);
        expect(errors, errors.join('\n')).toEqual([]);
      });
    }
  });
}
