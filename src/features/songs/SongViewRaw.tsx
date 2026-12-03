import { useEffect, useRef } from 'react';
import { strings, t } from '@/content';
import { SONG_FONT_SCALES } from '@/store/settings';
import { hasModifier, isTypingTarget } from '../shared/keyboard';
import type { SongLabelMode, SongViewApi } from './contract';
import { labelModeName, songText } from './messages';
import { useSongView } from './useSongView';

const LABEL_MODES: readonly SongLabelMode[] = ['name', 'degree', 'roman'];

/** True for '+' / '=' (same key without Shift) / numpad +. */
function isPlus(e: KeyboardEvent): boolean {
  return e.key === '+' || e.key === '=' || e.code === 'NumpadAdd';
}

/** True for '-' / '_' / '−' / numpad −. */
function isMinus(e: KeyboardEvent): boolean {
  return e.key === '-' || e.key === '_' || e.key === '−' || e.code === 'NumpadSubtract';
}

/** + / − transpose, D toggles degree labels. */
function useSongViewShortcuts(api: SongViewApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hasModifier(e) || isTypingTarget(e.target)) return;
      const a = apiRef.current;
      if (a.status !== 'ready') return;
      if (isPlus(e)) {
        e.preventDefault();
        a.transposeUp();
      } else if (isMinus(e)) {
        e.preventDefault();
        a.transposeDown();
      } else if (e.code === 'KeyD' && !e.repeat) {
        e.preventDefault();
        a.toggleDegree();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export interface SongViewRawProps {
  songId: string;
  /** Shows a back button when given. */
  onBack?: () => void;
}

/** Unstyled, fully usable song view (T-071). Styled page: T-033 with ChordProView. */
export function SongViewRaw({ songId, onBack }: SongViewRawProps) {
  const v = useSongView(songId);
  useSongViewShortcuts(v);

  const back = onBack ? (
    <button type="button" onClick={onBack}>
      {strings.common.back}
    </button>
  ) : null;

  if (v.status !== 'ready' || !v.song) {
    return (
      <section aria-label={strings.songs.title}>
        {back}
        <p>{v.status === 'loading' ? strings.common.loading : strings.songs.notFound}</p>
        {v.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
      </section>
    );
  }

  const { song } = v;
  return (
    // <section>, not <main>: the App shell already provides <main id="main"> (BUG-008).
    <section aria-labelledby="song-title">
      {back}
      <h1 id="song-title">{song.title}</h1>
      {song.artist && <p>{song.artist}</p>}
      {song.isSample && (
        <p>
          [{strings.common.sampleLyricsBadge}] {strings.songs.sampleNotice}
        </p>
      )}
      <p>
        {t(strings.songs.originalKey, { key: v.originalKeyDisplay })} ·{' '}
        <strong data-testid="song-current-key">
          {t(strings.songs.currentKey, { key: v.currentKeyDisplay })}
        </strong>
        {v.offset !== 0 && ` · ${t(strings.songs.transposeBy, { n: v.offsetDisplay })}`}
        {song.tempo !== null && ` · ${t(strings.songs.tempo, { bpm: song.tempo })}`}
        {song.time !== null && ` · ${t(strings.songs.timeSignature, { ts: song.time })}`}
      </p>

      <section aria-label={strings.common.key}>
        <button
          type="button"
          onClick={v.transposeDown}
          aria-label={strings.songs.transposeDownLabel}
        >
          {strings.songs.transposeDown} (−)
        </button>
        <span data-testid="song-offset"> {v.offsetDisplay} </span>
        <button type="button" onClick={v.transposeUp} aria-label={strings.songs.transposeUpLabel}>
          {strings.songs.transposeUp} (+)
        </button>
        <button type="button" onClick={v.resetToOriginal} disabled={v.offset === 0}>
          {strings.songs.resetKey}
        </button>
        <label>
          {strings.songs.yourKey}{' '}
          <select
            value={v.yourKey ?? ''}
            title={strings.songs.yourKeyHelp}
            onChange={(e) => v.saveYourKey(e.target.value === '' ? null : e.target.value)}
          >
            <option value="">—</option>
            {v.keyOptions.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label} ({o.offset > 0 ? `+${o.offset}` : o.offset})
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => v.saveYourKey()} disabled={v.isYourKey}>
          {strings.common.save}: {v.currentKeyDisplay}
        </button>
        {v.yourKey !== null && !v.isYourKey && (
          <button type="button" onClick={v.applyYourKey}>
            {songText('applyYourKey')} ({v.yourKeyDisplay})
          </button>
        )}
        {v.isYourKey && v.yourKeyDisplay !== null && (
          <span role="status"> {t(strings.songs.yourKeySaved, { key: v.yourKeyDisplay })}</span>
        )}
      </section>

      <fieldset>
        <legend>{songText('labelMode')} (D)</legend>
        {LABEL_MODES.map((m) => (
          <label key={m}>
            <input
              type="radio"
              name="song-label-mode"
              checked={v.labelMode === m}
              onChange={() => v.setLabelMode(m)}
            />
            {labelModeName(m)}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>{songText('fontScale')}</legend>
        {SONG_FONT_SCALES.map((s) => (
          <label key={s}>
            <input
              type="radio"
              name="song-font-scale"
              checked={v.fontScale === s}
              onChange={() => v.setFontScale(s)}
            />
            {Math.round(s * 100)}%
          </label>
        ))}
      </fieldset>

      <p>
        {songText('chordsUsed')}:{' '}
        <span data-testid="song-chords">{v.chords.map((c) => c.label).join(' ')}</span>
      </p>
      {v.degreeSummary !== '' && (
        <p>
          {strings.songs.progressionsUsed}:{' '}
          <span data-testid="song-degrees">{v.degreeSummary}</span>
        </p>
      )}

      {v.parseErrors.length > 0 && (
        <ul role="alert">
          {v.parseErrors.map((e, i) => (
            <li key={i} data-severity={e.severity}>
              {e.message}
            </li>
          ))}
        </ul>
      )}

      <div data-testid="song-lines" style={{ fontSize: `${v.fontScale * 1.125}rem` }}>
        {v.lines.map((line, i) => {
          if (line.kind === 'empty') return <br key={i} />;
          if (line.kind === 'section')
            return (
              <p key={i}>
                <em>{line.label}</em>
              </p>
            );
          if (line.kind === 'directive') return null;
          return (
            <p key={i}>
              {line.segments.map((seg, j) => (
                <span key={j}>
                  {seg.chord !== null && <b>[{v.renderChord(seg.chord)}]</b>}
                  {seg.text}
                </span>
              ))}
            </p>
          );
        })}
      </div>
      {v.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
    </section>
  );
}
