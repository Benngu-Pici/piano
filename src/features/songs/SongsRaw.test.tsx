import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { db } from '@/db/db';
import { useSettings } from '@/store/settings';
import { SongsRaw } from './SongsRaw';
import { SongViewRaw } from './SongViewRaw';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useSettings.getState().reset();
});

const keyDown = (init: KeyboardEventInit) => fireEvent.keyDown(window, init);

describe('SongsRaw', () => {
  it('adds (with validation), searches, opens, transposes, deletes', async () => {
    const { container } = render(<SongsRaw />);
    expect(container.querySelector('main')).toBeNull();
    await waitFor(() => expect(screen.getAllByTestId('song-item')).toHaveLength(3));
    expect(screen.getByText(/Chưa có bài nào/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm bài' }));
    const form = screen.getByRole('form', { name: 'Thêm bài' });
    const textarea = form.querySelector('textarea');
    if (!textarea) throw new Error('no textarea');
    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Em]hai [G' },
    });
    expect(screen.getByTestId('song-editor-errors').textContent).toMatch(/dòng 3/);
    expect(within(form).getByRole('button', { name: 'Lưu' })).toHaveProperty('disabled', true);
    // unknown chord: warning only, Lưu stays enabled (BUG-014)
    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Hx]hai' },
    });
    const warning = within(screen.getByTestId('song-editor-errors')).getByText(/hợp âm lạ "Hx"/);
    expect(warning.getAttribute('data-severity')).toBe('warning');
    expect(within(form).getByRole('button', { name: 'Lưu' })).toHaveProperty('disabled', false);
    fireEvent.change(textarea, {
      target: { value: '{title: Bài riêng}\n{key: G}\n[G]Một [Em]hai [C]ba [D]bốn' },
    });
    expect(screen.queryByTestId('song-editor-errors')).toBeNull();
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.getAllByTestId('song-item')).toHaveLength(4));
    expect(await db.songs.count()).toBe(1);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bai rieng' } });
    expect(screen.getAllByTestId('song-item')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Mở bài: Bài riêng' }));
    await waitFor(() => expect(screen.getByTestId('song-current-key').textContent).toMatch(/G$/));
    keyDown({ key: '+', code: 'Equal' });
    keyDown({ key: '+', code: 'Equal' });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/A$/);
    expect(screen.getByTestId('song-chords').textContent).toBe('A F♯m D E');
    keyDown({ key: 'd', code: 'KeyD' });
    expect(screen.getByTestId('song-chords').textContent).toBe('1 6m 4 5');
    expect(screen.getByTestId('song-degrees').textContent).toBe('1–6m–4–5');
    keyDown({ key: '-', code: 'Minus' });
    expect(screen.getByTestId('song-offset').textContent?.trim()).toBe('+1');
    await waitFor(async () =>
      expect((await db.songs.toArray())[0]).toMatchObject({ transpose: 1, labelMode: 'degree' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mở bài: Bài riêng' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toMatch(/Xóa bài "Bài riêng"\?/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Xóa' }));
    });
    await waitFor(async () => expect(await db.songs.count()).toBe(0));
    expect(screen.getByText(/Không có bài nào khớp/)).toBeTruthy();
  });

  it('edits a user song', async () => {
    await db.songs.add({
      id: 'u1',
      title: 'Cũ',
      chordpro: '{key: C}\n[C]a',
      originalKey: 'C',
      yourKey: null,
      transpose: 0,
      labelMode: 'name',
      createdAt: 1,
      updatedAt: 1,
    });
    render(<SongsRaw />);
    await waitFor(() => expect(screen.getAllByTestId('song-item')).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: 'Sửa' }));
    const form = await screen.findByRole('form', { name: 'Sửa bài' });
    const title = within(form).getAllByRole('textbox')[0];
    if (!title) throw new Error('no title');
    fireEvent.change(title, { target: { value: 'Mới' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }));
    await waitFor(async () => expect((await db.songs.get('u1'))?.title).toBe('Mới'));
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('SongViewRaw', () => {
  it('sample song: shortcuts ignored in inputs, not-found id', async () => {
    const { unmount } = render(<SongViewRaw songId="mau-mua-dong-nam-ay" />);
    await waitFor(() => expect(screen.getByTestId('song-current-key').textContent).toMatch(/G$/));
    expect(screen.getByText(/không phải lời bài hát thật/)).toBeTruthy();
    const select = screen.getByRole('combobox');
    fireEvent.keyDown(select, { key: '+', code: 'Equal' }); // select is a typing target
    expect(screen.getByTestId('song-offset').textContent?.trim()).toBe('0');
    fireEvent.change(select, { target: { value: 'A' } });
    expect(screen.getByTestId('song-current-key').textContent).toMatch(/A$/);
    expect(screen.getByRole('status').textContent).toMatch(/Đã lưu tone A/);
    fireEvent.click(screen.getByRole('radio', { name: '150%' }));
    expect(screen.getByTestId('song-lines').getAttribute('style')).toMatch(/1\.6875rem/);
    unmount();
    render(<SongViewRaw songId="khong-co" />);
    expect(await screen.findByText('Không tìm thấy bài này.')).toBeTruthy();
  });
});
