/// <reference lib="dom" />
import { expect, test } from '@playwright/test';

test('opens the weekly sheet music and plays a slow single-hand example on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today');
  await page.getByRole('link', { name: 'Giáo trình tuần này và bản nhạc hai tay' }).click();
  await expect(page.getByRole('heading', { name: 'Giáo trình piano', exact: true })).toBeVisible();
  await page.getByLabel('Chọn bài trong sách').selectOption('lantern');
  await expect(page.getByRole('img', { name: /^Bản nhạc hai tay, ô 1 / }).first()).toBeVisible();
  await page.getByLabel('Nghe mẫu').selectOption('left');
  await page.getByRole('button', { name: 'Tập chậm' }).click();
  await page.getByRole('button', { name: 'Phát bản mẫu' }).click();
  await expect(page.getByRole('button', { name: 'Dừng phát' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dừng phát' }).click();
  await expect(page.getByRole('button', { name: 'In bài / lưu PDF' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('mobile daily plan opens the assigned exercise and preserves its place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today');
  await page.getByLabel('Hôm nay bạn tập thế nào?').selectOption('planNoInstrument');
  await expect(page.getByRole('heading', { name: 'Buổi tập hôm nay' })).toBeVisible();
  const open = page.getByRole('link', { name: 'Mở bài tập' });
  const href = await open.getAttribute('href');
  await open.click();
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === href);
  await page.getByRole('link', { name: '← Buổi tập hôm nay' }).click();
  await expect(page.getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  await page.getByRole('button', { name: 'Xong khối' }).click();
  await expect(page.getByText(/Khối 2\//)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Khối 2\//)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('melody playback accepts touchscreen notes and stores an attempt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/melody');
  await page.getByLabel('Bạn đàn bằng gì?').selectOption('touch');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Đến lượt bạn — đàn lại câu vừa nghe')).toBeVisible();
  for (const note of [60, 62, 64]) {
    const key = page.locator(`g[data-midi="${note}"]`);
    await key.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await key.dispatchEvent('pointerup', { pointerType: 'touch' });
  }
  await expect(page.getByText('Nốt 3/3')).toBeVisible();
  await page.getByRole('button', { name: 'Chấm câu' }).click();
  await expect(page.getByText(/^Đáp án:/)).toBeVisible();
  await page.getByRole('button', { name: 'Kết thúc buổi tập' }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('pianoear');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database
                .transaction('attempts')
                .objectStore('attempts')
                .index('feature')
                .count('melodyEcho');
              count.onsuccess = () => {
                database.close();
                resolve(count.result);
              };
              count.onerror = () => {
                database.close();
                reject(count.error);
              };
            };
          }),
      ),
    )
    .toBe(1);
});

test('song assistant moves through the steps and saves transposed chords in the library', async ({
  page,
}) => {
  await page.goto('/protocol');
  for (let step = 1; step <= 6; step++) {
    await expect(page.getByText(`Bước ${step}/6`)).toBeVisible();
    await page.getByRole('button', { name: 'Xong bước này' }).click();
  }
  await page.getByLabel('Tên bài').fill('Bài thử gỡ hợp âm');
  await page.getByLabel('Vòng hợp âm').fill('C G Am F');
  await page.getByRole('button', { name: 'Nâng một nửa cung' }).click();
  await expect(page.getByText('Db Ab Bbm Gb')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu vào Kho bài' }).click();
  await expect(page).toHaveURL(/\/songs\/.+/);
  await expect(page.getByRole('heading', { name: 'Bài thử gỡ hợp âm' })).toBeVisible();
});

test('weekly checkpoint scores only completed sections and opens the fixed count', async ({
  page,
}) => {
  await page.goto('/checkpoint?week=1');
  await expect(
    page.getByRole('heading', { name: 'Kiểm tra cuối tuần', exact: true }),
  ).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('pianoear');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('sessions', 'readwrite');
          const table = tx.objectStore('sessions');
          const now = Date.now();
          const rows = [
            ['earDegree', 20],
            ['progressionQuiz', 10],
            ['melodyEcho', 10],
            ['chordDrill', 20],
          ] as const;
          for (const [feature, total] of rows) {
            table.put({
              id: feature,
              feature,
              startedAt: now - 60_000,
              endedAt: now,
              config: { checkpointWeek: 1 },
              stats: {
                total,
                correct: total * 0.8,
                wrong: total * 0.2,
                skipped: 0,
                accuracy: 0.8,
                bestStreak: 1,
                avgReactionMs: null,
              },
            });
          }
          table.put({
            id: 'partial-ear',
            feature: 'earDegree',
            startedAt: now,
            endedAt: now + 1000,
            config: { checkpointWeek: 1 },
            stats: {
              total: 1,
              correct: 0,
              wrong: 1,
              skipped: 0,
              accuracy: 0,
              bestStreak: 0,
              avgReactionMs: null,
            },
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
  );
  await page.reload();
  await expect(page.getByText('16/20 · 80%').first()).toBeVisible();
  await expect(page.getByText('Tổng: 80%')).toBeVisible();
  await page.getByRole('link', { name: /Làm lại.*Nghe bậc/ }).click();
  await expect(page).toHaveURL(/\/ear\?checkpoint=1$/);
  await expect(page.getByText('Tuần 1 · 20 câu')).toBeVisible();
  await expect(page.getByRole('link', { name: '← Kiểm tra cuối tuần' })).toBeVisible();
});
