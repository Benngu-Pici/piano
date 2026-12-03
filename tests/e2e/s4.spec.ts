/// <reference lib="dom" />
// page.evaluate / addInitScript callbacks run in the browser (tsconfig.node.json has no DOM lib).
import { expect, test, type ConsoleMessage, type Locator, type Page } from '@playwright/test';
import { strings, t } from '../../src/content/strings.vi.ts';

/**
 * S4 end-to-end flows (T-093): F3 Đố vòng hòa âm (/quiz) and F4 Kho bài (/songs, /songs/:id),
 * plus the Dexie v1 → v2 migration seen from the UI. Texts come from src/content/strings.vi.ts
 * (quiz.*, songs.*, common.*, feedback.*, status.*).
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

interface AttemptProbe {
  feature: string;
  ok: boolean;
  prompt: Record<string, unknown>;
}

/** Reads every row of IndexedDB `pianoear` / `attempts` (raw IDB, no Dexie). */
async function readAttempts(page: Page): Promise<AttemptProbe[]> {
  return page.evaluate(
    () =>
      new Promise<AttemptProbe[]>((resolve, reject) => {
        const open = indexedDB.open('pianoear');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('attempts')) {
            db.close();
            resolve([]);
            return;
          }
          const req = db.transaction('attempts', 'readonly').objectStore('attempts').getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as AttemptProbe[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** Reads one row of a store of IndexedDB `pianoear` (undefined when missing). */
async function readRow(
  page: Page,
  store: string,
  key: string,
): Promise<Record<string, unknown> | undefined> {
  return page.evaluate(
    ([storeName, k]) =>
      new Promise<Record<string, unknown> | undefined>((resolve, reject) => {
        const open = indexedDB.open('pianoear');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(storeName)) {
            db.close();
            resolve(undefined);
            return;
          }
          const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(k);
          req.onsuccess = () => {
            db.close();
            resolve(req.result as Record<string, unknown> | undefined);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    [store, key] as const,
  );
}

const scoreRegion = (page: Page): Locator => page.getByRole('region', { name: 'Điểm' });

/** Presses keys of the computer-keyboard fallback together (a chord), then releases them. */
async function playChord(page: Page, keys: readonly string[]): Promise<void> {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(120);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
  await page.waitForTimeout(80);
}

/* ------------------------------------------------------------------ */
/* F3 Đố vòng hòa âm                                                   */
/* ------------------------------------------------------------------ */

test.describe('Đố vòng hòa âm (/quiz)', () => {
  test('choice mode: Enter starts, digit 1 answers, feedback + score, attempt persisted', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await seedSettings(page, { keyboardFallback: true, preferredKeys: ['C'] });
    await page.goto('/quiz');
    await expect(page.getByRole('heading', { level: 1, name: 'Đố vòng hòa âm' })).toBeVisible();
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Enter');

    const options = page.getByRole('group', { name: 'Chọn đáp án' });
    await expect(options.getByRole('button').first()).toBeEnabled();
    expect(await options.getByRole('button').count()).toBeGreaterThanOrEqual(2);
    const feedback = page.getByTestId('quiz-feedback');
    // strings.quiz.answerWithKeys
    await expect(feedback).toContainText(/Bấm phím 1–\d/);

    await page.keyboard.press('1');
    await expect(feedback).toHaveText(/^(Đúng!|Sai)/);
    // Reveal: strings.quiz.showInKey
    await expect(page.getByTestId('quiz-reveal')).toHaveText(/^Ở tone C: \S+( – \S+)+$/);
    await expect(options.getByRole('button').first()).toBeDisabled();
    await expect(scoreRegion(page).getByText(/^Đúng [01]\/1$/)).toBeVisible();

    await expect
      .poll(async () => (await readAttempts(page)).filter((a) => a.feature === 'progressionQuiz'))
      .toHaveLength(1);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const rows = (await readAttempts(page)).filter((a) => a.feature === 'progressionQuiz');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.prompt).toMatchObject({ key: 'C' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('choice mode: Enter skips to the next question, Esc stops and shows the summary', async ({
    page,
  }) => {
    await seedSettings(page, { preferredKeys: ['C'] });
    await page.goto('/quiz');
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Enter');
    const options = page.getByRole('group', { name: 'Chọn đáp án' });
    await expect(options.getByRole('button').first()).toBeEnabled();
    await page.keyboard.press('2');
    await expect(page.getByTestId('quiz-feedback')).toHaveText(/^(Đúng!|Sai)/);
    await page.keyboard.press('Enter');
    await expect(options.getByRole('button').first()).toBeEnabled();
    await page.keyboard.press('Escape');
    // strings.common.sessionSummary
    await expect(page.getByRole('heading', { name: 'Tổng kết phiên tập' })).toBeVisible();
  });

  test('play mode: playing C–G–Am–F on the keyboard fallback is graded correct', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    // Deterministic question: Math.random → 0 picks the first progression of the pool.
    await page.addInitScript(() => {
      Math.random = () => 0;
    });
    await seedSettings(page, { keyboardFallback: true, preferredKeys: ['C'] });
    await page.goto('/quiz');

    await page.getByRole('tab', { name: 'Đàn lại trên MIDI' }).click();
    const pool = page.getByRole('group', { name: 'Vòng được hỏi' });
    // "Tất cả" while everything is selected → keeps only the first progression (1–5–6–4).
    await pool.getByRole('button', { name: 'Tất cả', exact: true }).click();
    await pool.getByRole('button', { name: 'Vòng 1–6–4–5', exact: true }).click();
    await expect(pool.locator('button[aria-pressed="true"]')).toHaveCount(2);
    await expect(pool.getByRole('button', { name: 'Vòng 1–5–6–4', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: /^Bắt đầu/ }).click();
    const slots = page.getByRole('list', { name: 'Đàn lại vòng vừa nghe' }).getByRole('listitem');
    await expect(slots).toHaveCount(4);
    const lastTry = page.getByTestId('quiz-last-try');
    await expect(lastTry).toContainText('Hợp âm 1/4');

    // C = A D G (C4 E4 G4), G = S G J (D4 G4 B4), Am = D H K (E4 A4 C5), F = F H K (F4 A4 C5)
    await playChord(page, ['a', 'd', 'g']);
    await expect(slots.nth(0)).toHaveAttribute('data-slot-state', /done|playing/);
    await expect(lastTry).toContainText('Hợp âm 2/4');
    await playChord(page, ['s', 'g', 'j']);
    await expect(lastTry).toContainText('Hợp âm 3/4');
    await playChord(page, ['d', 'h', 'k']);
    await expect(lastTry).toContainText('Hợp âm 4/4');
    await playChord(page, ['f', 'h', 'k']);

    await expect(page.getByTestId('quiz-feedback')).toHaveText(/^Đúng!/);
    await expect(page.getByTestId('quiz-reveal')).toHaveText('Ở tone C: C – G – Am – F');
    await expect(scoreRegion(page).getByText('Đúng 1/1')).toBeVisible();
    await expect
      .poll(async () =>
        (await readAttempts(page)).filter((a) => a.feature === 'progressionQuiz' && a.ok),
      )
      .toHaveLength(1);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('play mode: a wrong chord is flagged and the slot is not advanced', async ({ page }) => {
    await page.addInitScript(() => {
      Math.random = () => 0;
    });
    await seedSettings(page, { keyboardFallback: true, preferredKeys: ['C'] });
    await page.goto('/quiz');
    await page.getByRole('tab', { name: 'Đàn lại trên MIDI' }).click();
    await page.getByRole('button', { name: /^Bắt đầu/ }).click();
    const lastTry = page.getByTestId('quiz-last-try');
    await expect(lastTry).toContainText('Hợp âm 1/4');
    // Math.random = 0 → first quizable progression (1–5–6–4) in C: first chord is C. Play Dm.
    await playChord(page, ['s', 'f', 'h']);
    // strings.quiz.wrongChord
    await expect(lastTry).toContainText('Chưa đúng hợp âm 1, thử lại');
    await expect(lastTry).toContainText('Hợp âm 1/4');
  });
});

/* ------------------------------------------------------------------ */
/* F4 Kho bài                                                          */
/* ------------------------------------------------------------------ */

const SONG_TITLE = 'QA bài thử nghiệm';
/** Unknown chord → non-blocking warning (line 4). */
const WARN_SONG = `{title: ${SONG_TITLE}}
{key: C}

[C]Một hai [Hx]ba bốn
[F]Năm sáu [G]bảy tám`;
/** Unclosed bracket → blocking error (line 4). */
const BROKEN_SONG = WARN_SONG.replace('[Hx]ba', '[Em ba');
const GOOD_SONG = WARN_SONG.replace('[Hx]', '[Am]');

const currentKey = (page: Page): Locator => page.getByTestId('song-current-key');

test.describe('Kho bài (/songs)', () => {
  test('add with a ChordPro warning + error, fix, save, open, transpose, degrees, persist, delete', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto('/songs');
    await expect(page.getByRole('heading', { level: 1, name: 'Kho bài' })).toBeVisible();
    // 3 sample songs, "Bài mẫu" section.
    await expect(page.getByTestId('song-card')).toHaveCount(3);

    await page.getByRole('button', { name: 'Thêm bài' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Thêm bài' });
    await expect(dialog).toBeVisible();
    const textarea = dialog.getByLabel('Lời và hợp âm (ChordPro)');
    const lineErrors = dialog.getByTestId('song-editor-errors');
    const save = dialog.getByRole('button', { name: 'Lưu', exact: true });

    // Unknown chord [Hx]: a warning only — still savable, textarea not invalid.
    await textarea.fill(WARN_SONG);
    const warning = t(strings.songs.parseWarning, {
      line: 4,
      reason: t(strings.songs.reasonUnknownChord, { text: 'Hx' }),
    });
    await expect(lineErrors).toContainText(warning);
    await expect(lineErrors.locator('li[data-severity="warning"]')).toHaveCount(1);
    await expect(lineErrors.locator('li[data-severity="error"]')).toHaveCount(0);
    await expect(save).toBeEnabled();
    await expect(textarea).not.toHaveAttribute('aria-invalid', 'true');

    // Unclosed bracket: a blocking error.
    await textarea.fill(BROKEN_SONG);
    const error = t(strings.songs.parseError, {
      line: 4,
      reason: strings.songs.reasonUnclosedBracket,
    });
    await expect(lineErrors).toContainText(error);
    await expect(lineErrors.locator('li[data-severity="error"]')).toHaveCount(1);
    await expect(save).toBeDisabled();
    await expect(textarea).toHaveAttribute('aria-invalid', 'true');

    // The error is a button that selects the line in the textarea (keyboard-reachable).
    await lineErrors.getByRole('button').first().click();
    await expect(textarea).toBeFocused();

    await textarea.fill(GOOD_SONG);
    await expect(lineErrors).toBeHidden();
    await expect(textarea).not.toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByTestId('song-editor-key')).toHaveText('Tone nhận ra: C');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();

    const mySongs = page.getByRole('list', { name: /Bài của bạn/ });
    await expect(mySongs.getByTestId('song-card')).toHaveCount(1);
    await mySongs.getByRole('link', { name: `Mở bài: ${SONG_TITLE}` }).click();
    await expect(page).toHaveURL(/\/songs\/[^/]+$/);
    const songUrl = page.url();
    await expect(page.getByRole('heading', { level: 1, name: SONG_TITLE })).toBeVisible();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: C');

    // Keyboard shortcuts on the page body: + + → D (+2), D → degree labels.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(currentKey(page)).toHaveText('Tone đang đàn: D');
    await expect(page.getByTestId('song-offset')).toHaveText('+2');
    const chords = page.getByTestId('song-chords').getByRole('listitem');
    await expect(chords.first()).toHaveAttribute('data-chord-label', 'D');

    await page.keyboard.press('d');
    await expect(chords.first()).toHaveAttribute('data-chord-label', '1');
    await expect(page.getByRole('button', { name: 'Bậc (1–7)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('d');
    await expect(chords.first()).toHaveAttribute('data-chord-label', 'D');
    await page.keyboard.press('-');
    await page.keyboard.press('+');
    await expect(currentKey(page)).toHaveText('Tone đang đàn: D');

    // Offset is persisted on the song row.
    await expect
      .poll(async () => (await readRow(page, 'songs', songUrl.split('/').pop() ?? ''))?.transpose)
      .toBe(2);
    await page.reload();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: D');
    await expect(page.getByTestId('song-offset')).toHaveText('+2');

    // Delete with confirmation.
    await page.getByRole('link', { name: 'Kho bài' }).first().click();
    await expect(page).toHaveURL(/\/songs$/);
    await page.getByRole('button', { name: `Xóa: ${SONG_TITLE}` }).click();
    const confirm = page.getByRole('dialog', { name: 'Xóa bài' });
    await expect(confirm).toContainText(`Xóa bài "${SONG_TITLE}"? Không thể hoàn tác.`);
    await confirm.getByRole('button', { name: 'Hủy' }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByRole('link', { name: `Mở bài: ${SONG_TITLE}` })).toBeVisible();

    await page.getByRole('button', { name: `Xóa: ${SONG_TITLE}` }).click();
    await confirm.getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByRole('link', { name: `Mở bài: ${SONG_TITLE}` })).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('song-card')).toHaveCount(3);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the editor is usable with the keyboard only (Tab to fields, Esc closes)', async ({
    page,
  }) => {
    await page.goto('/songs');
    const add = page.getByRole('button', { name: 'Thêm bài' }).first();
    await add.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Thêm bài' });
    await expect(dialog).toBeVisible();
    // Focus is inside the dialog.
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('search is accent-insensitive', async ({ page }) => {
    await page.goto('/songs');
    await page.getByRole('searchbox').fill('chieu pho');
    await expect(page.getByTestId('song-card')).toHaveCount(1);
    await expect(page.getByRole('link', { name: /Chiều phố nhỏ/ })).toBeVisible();
    await page.getByRole('searchbox').fill('zzzz');
    await expect(page.getByText('Không có bài nào khớp "zzzz".')).toBeVisible();
  });

  test('sample song: "Tone của bạn" is saved and survives reload', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/songs/mau-chieu-pho-nho');
    await expect(currentKey(page)).toHaveText('Tone đang đàn: C');
    // Sample lyrics badge (strings.common.sampleLyricsBadge) — no copyrighted lyrics.
    await expect(
      page.getByText('Lời mẫu tự viết chỉ để tập đệm', { exact: false }).first(),
    ).toBeVisible();

    const up = page.getByRole('button', { name: 'Nâng nửa cung' });
    await up.click();
    await up.click();
    await up.click();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: E♭');
    await page.getByRole('button', { name: 'Lưu tone E♭ cho bài này' }).click();
    await expect(page.getByTestId('song-your-key')).toHaveText('Tone của bạn: E♭');

    await page.getByRole('button', { name: 'Về tone gốc' }).click();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: C');
    await page.getByRole('button', { name: 'Về tone của bạn (E♭)' }).click();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: E♭');

    await expect
      .poll(async () => (await readRow(page, 'songPrefs', 'mau-chieu-pho-nho'))?.yourKey)
      .toBe('Eb');
    await page.reload();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: E♭');
    await expect(page.getByTestId('song-your-key')).toHaveText('Tone của bạn: E♭');

    await page.goto('/songs');
    const card = page.getByTestId('song-card').filter({ hasText: 'Chiều phố nhỏ' });
    await expect(card).toContainText('Tone của bạn: E♭');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('offset badge and key picker agree after +7 (BUG-018)', async ({ page }) => {
    await page.goto('/songs/mau-chieu-pho-nho');
    await expect(currentKey(page)).toHaveText('Tone đang đàn: C');
    await page.getByRole('heading', { level: 1 }).click();
    for (let i = 0; i < 7; i += 1) await page.keyboard.press('+');
    await expect(currentKey(page)).toHaveText('Tone đang đàn: G');
    const selected = await page
      .getByTestId('song-key-select')
      .evaluate((el) => (el as HTMLSelectElement).selectedOptions[0]?.textContent ?? '');
    const badge = (await page.getByTestId('song-offset').textContent()) ?? '';
    expect(selected).toContain(`(${badge})`);
  });

  test('editor: Esc on a dirty draft asks before discarding (BUG-017)', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/songs');
    await page.getByRole('button', { name: strings.songs.addSong }).first().click();
    const dialog = page.getByRole('dialog', { name: strings.songs.addSong });
    await expect(dialog).toBeVisible();
    const textarea = dialog.getByLabel(strings.songs.chordproLabel);
    const draft = '{title: Nháp QA}\n[C]Một hai';
    await textarea.fill(draft);

    const confirm = page.getByRole('dialog', { name: strings.songs.discardTitle });
    await page.keyboard.press('Escape');
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(strings.songs.discardMessage);

    // "Quay lại" keeps the draft.
    await confirm.getByRole('button', { name: strings.common.back, exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(textarea).toHaveValue(draft);

    // Esc again → confirm → "Bỏ bản nháp" closes the editor; reopening starts empty.
    await page.keyboard.press('Escape');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: strings.songs.discardConfirm, exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: strings.songs.addSong }).first().click();
    await expect(dialog.getByLabel(strings.songs.chordproLabel)).toHaveValue('');
    // Clean draft: Esc closes straight away.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(confirm).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('song view with keyboard fallback on: D toggles degrees and plays no note', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await seedSettings(page, { keyboardFallback: true });
    await page.goto('/songs/mau-chieu-pho-nho');
    await expect(currentKey(page)).toHaveText(t(strings.songs.currentKey, { key: 'C' }));
    await page.getByRole('heading', { level: 1 }).click();
    const chords = page.getByTestId('song-chords').getByRole('listitem');
    await expect(chords.first()).toHaveAttribute('data-chord-label', 'C');

    // Hold D (= E4 on the fallback) and navigate client-side to /device while it is held:
    // if the fallback were not suspended on the song view, E4 would show as held there.
    await page.keyboard.down('d');
    await expect(chords.first()).toHaveAttribute('data-chord-label', '1');
    await page
      .getByRole('navigation', { name: strings.nav.menu })
      .first()
      .getByRole('link', { name: strings.nav.device, exact: true })
      .click();
    await expect(page).toHaveURL(/\/device$/);
    const piano = page.getByRole('group', { name: 'Bàn phím piano ảo' });
    await expect(piano).toBeVisible();
    await expect(piano.getByRole('button', { pressed: true })).toHaveCount(0);
    await page.keyboard.up('d');

    // Control: on /device the fallback is live, so the same key does press E4.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.down('d');
    await expect(piano.getByRole('button', { name: /^E4\b/, pressed: true })).toBeVisible();
    await page.keyboard.up('d');
    await expect(piano.getByRole('button', { pressed: true })).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('extended chords 7(b9), m(maj7), 6/9: no warnings, transpose +2', async ({ page }) => {
    const errors = collectErrors(page);
    const title = 'QA hợp âm mở rộng';
    await page.goto('/songs');
    await page.getByRole('button', { name: strings.songs.addSong }).first().click();
    const dialog = page.getByRole('dialog', { name: strings.songs.addSong });
    await dialog
      .getByLabel(strings.songs.chordproLabel)
      .fill(`{title: ${title}}\n{key: C}\n\n[C7(b9)]Một hai [Cm(maj7)]ba bốn [C6/9]năm`);
    await expect(dialog.getByTestId('song-editor-key')).toBeVisible();
    await expect(dialog.getByTestId('song-editor-errors')).toHaveCount(0);
    const save = dialog.getByRole('button', { name: strings.common.save, exact: true });
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();

    await page.getByRole('link', { name: `${strings.songs.openSong}: ${title}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    const chords = page.getByTestId('song-chords').getByRole('listitem');
    await expect(chords).toHaveCount(3);
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(currentKey(page)).toHaveText(t(strings.songs.currentKey, { key: 'D' }));
    const labels = await chords.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-chord-label')),
    );
    // Display spelling uses the flat sign (like E♭).
    expect(labels).toEqual(['D7(♭9)', 'Dm(maj7)', 'D6/9']);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('Đố vòng hòa âm a11y', () => {
  test('chord slots are not labelled "Đàn lại…" in choice mode (BUG-016)', async ({ page }) => {
    await seedSettings(page, { preferredKeys: ['C'] });
    await page.goto('/quiz');
    await page.getByRole('button', { name: /^Bắt đầu/ }).click();
    await expect(page.getByRole('group', { name: 'Chọn đáp án' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Đàn lại vòng vừa nghe' })).toHaveCount(0);
  });
});

/* ------------------------------------------------------------------ */
/* Dexie v1 → v2 migration                                             */
/* ------------------------------------------------------------------ */

test.describe('Dexie v2 migration (songs)', () => {
  test('a v1 song row (key/userKey) opens in the user key after upgrade', async ({ page }) => {
    const errors = collectErrors(page);
    // Blank same-origin document so the app does not open the DB first.
    await page.route('**/__seed', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>seed</title>',
      }),
    );
    await page.goto('/__seed');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          // Dexie version(1) = IndexedDB version 10; v1 schema of src/db/db.ts.
          const req = indexedDB.open('pianoear', 10);
          req.onerror = () => reject(req.error);
          req.onupgradeneeded = () => {
            const db = req.result;
            const attempts = db.createObjectStore('attempts', {
              keyPath: 'id',
              autoIncrement: true,
            });
            attempts.createIndex('feature', 'feature');
            attempts.createIndex('sessionId', 'sessionId');
            attempts.createIndex('at', 'at');
            attempts.createIndex('[feature+at]', ['feature', 'at']);
            const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
            sessions.createIndex('feature', 'feature');
            sessions.createIndex('startedAt', 'startedAt');
            db.createObjectStore('practiceLog', { keyPath: 'date' });
            db.createObjectStore('settings', { keyPath: 'key' });
            const songs = db.createObjectStore('songs', { keyPath: 'id' });
            songs.createIndex('title', 'title');
            songs.createIndex('updatedAt', 'updatedAt');
            songs.put({
              id: 'legacy-v1',
              title: 'Bài cũ v1',
              key: 'C',
              userKey: 'D',
              chordpro: '{title: Bài cũ v1}\n{key: C}\n[C]Một [G]hai [Am]ba [F]bốn',
              createdAt: 1,
              updatedAt: 1,
            });
          };
          req.onsuccess = () => {
            req.result.close();
            resolve();
          };
        }),
    );

    await page.goto('/songs');
    const card = page.getByTestId('song-card').filter({ hasText: 'Bài cũ v1' });
    await expect(card).toContainText('Tone gốc: C');
    await expect(card).toContainText('Tone của bạn: D');
    await card.getByRole('link').click();
    await expect(currentKey(page)).toHaveText('Tone đang đàn: D');
    await expect(page.getByTestId('song-your-key')).toHaveText('Tone của bạn: D');

    const row = await readRow(page, 'songs', 'legacy-v1');
    expect(row).toMatchObject({ originalKey: 'C', yourKey: 'D', transpose: 2, labelMode: 'name' });
    expect(row).not.toHaveProperty('key');
    expect(row).not.toHaveProperty('userKey');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
