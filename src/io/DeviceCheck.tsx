import { useEffect, useRef, useState } from 'react';
import { strings, t } from '@/content';
import {
  ensureAudio,
  getAudioStatus,
  getVolume,
  onAudioStatus,
  playChord,
  playCadence,
  playNote,
  setVolume,
  stopAll,
  type AudioStatus,
} from './audio';
import { midiBus } from './bus';
import { heldNotes } from './heldNotes';
import {
  disableKeyboardFallback,
  enableKeyboardFallback,
  isKeyboardFallbackEnabled,
} from './keyboardFallback';
import { createMetronome, type Metronome } from './metronome';
import { midiStats, type MidiInputInfo, type MidiStatus } from './midiInput';
import { midiToLabel } from './noteName';
import { useMidiInput } from './useMidiInput';

const D = strings.device;
const C = strings.common;

/**
 * TODO(strings): các key chưa có trong `strings.device.*` / `strings.common.*` — tạm để đây,
 * xóa khi content-curator thêm vào strings.vi.ts (tên key đề xuất giữ nguyên).
 */
const TODO_STRINGS = {
  statusIdle: 'Chưa kết nối',
  error: 'Lỗi: {error}',
  soundingNotes: 'Nốt đang kêu (tính pedal): {notes}',
  latencyAvg: 'trung bình gần đây: {ms} ms',
  playThrough: 'Phát tiếng khi bấm',
  enableAudio: 'Bật âm thanh',
  volume: 'Âm lượng',
  testChord: 'Phát hợp âm C',
  cadenceMajor: 'Cadence C trưởng',
  cadenceMinor: 'Cadence A thứ',
  metronomeOn: 'Bật metronome {bpm} BPM',
  metronomeOff: 'Tắt metronome',
  beat: 'Phách: {beat}',
} as const;

const METRO_BPM = 80;
const EMPTY = '—';

function midiStatusText(
  status: MidiStatus,
  inputs: readonly MidiInputInfo[],
  selectedId: string | null,
): string {
  switch (status) {
    case 'idle':
      return TODO_STRINGS.statusIdle;
    case 'requesting':
      return D.statusRequesting;
    case 'denied':
      return D.statusDenied;
    case 'unsupported':
      return D.statusUnsupported;
    case 'ready': {
      if (inputs.length === 0) return D.statusNoDevice;
      const sel = inputs.find((i) => i.id === selectedId);
      const name = sel ? sel.name : inputs.map((i) => i.name).join(', ');
      return t(D.statusConnected, { name });
    }
  }
}

const AUDIO_TEXT: Record<AudioStatus, string> = {
  idle: D.audioLocked,
  loading: D.soundLoading,
  ready: D.soundReady,
  fallback: D.soundFallback,
};

/** Màn hình kiểm tra thiết bị — bản thô, không style (AG-Designer làm sau). */
export function DeviceCheckRaw() {
  const midi = useMidiInput();
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(getAudioStatus());
  const [vol, setVol] = useState(getVolume());
  const [kb, setKb] = useState(isKeyboardFallbackEnabled());
  const [playThrough, setPlayThrough] = useState(true);
  const [avgLatency, setAvgLatency] = useState<number | null>(null);
  const [metroOn, setMetroOn] = useState(false);
  const [beat, setBeat] = useState<string>('');
  const metro = useRef<Metronome | null>(null);

  useEffect(() => onAudioStatus(setAudioStatus), []);

  // Phát tiếng khi bấm phím (MIDI/bàn phím) để nghe thử.
  useEffect(() => {
    if (!playThrough) return;
    const stops = new Map<number, () => void>();
    const unsub = midiBus.subscribe((e) => {
      if (e.type === 'sustain' && !e.value) {
        const held = new Set(heldNotes.getHeld());
        for (const [n, stop] of stops) {
          if (!held.has(n)) {
            stop();
            stops.delete(n);
          }
        }
        return;
      }
      if (e.note === undefined) return;
      if (e.type === 'noteon') {
        stops.get(e.note)?.();
        stops.set(e.note, playNote(e.note, 4, { velocity: e.velocity ?? 80 }));
      } else if (e.type === 'noteoff' && !heldNotes.isSustainOn()) {
        stops.get(e.note)?.();
        stops.delete(e.note);
      }
    });
    return () => {
      unsub();
      for (const stop of stops.values()) stop();
    };
  }, [playThrough]);

  useEffect(() => {
    const id = setInterval(() => {
      const arr = midiStats.recentLatencies;
      setAvgLatency(arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    }, 500);
    return () => clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      metro.current?.stop();
    },
    [],
  );

  const toggleKb = () => {
    if (kb) disableKeyboardFallback();
    else enableKeyboardFallback();
    setKb(!kb);
  };

  const toggleMetro = async () => {
    await ensureAudio();
    if (!metro.current) {
      metro.current = createMetronome({
        bpm: METRO_BPM,
        beatsPerBar: 4,
        onTick: (t) => setBeat(`${t.bar + 1}.${t.beat + 1}`),
      });
    }
    if (metroOn) metro.current.stop();
    else metro.current.start();
    setMetroOn(!metroOn);
  };

  const held = midi.heldNotes.map(midiToLabel).join(' ') || EMPTY;
  const sounding = midi.soundingNotes.map(midiToLabel).join(' ') || EMPTY;

  return (
    <section>
      <h2>{D.title}</h2>
      <p>{D.subtitle}</p>

      <h3>{D.midiSection}</h3>
      <p>
        {D.status}: {midiStatusText(midi.status, midi.inputs, midi.selectedId)}
      </p>
      {midi.error && <p>{t(TODO_STRINGS.error, { error: midi.error })}</p>}
      {(midi.status === 'idle' || midi.status === 'denied') && (
        <button type="button" onClick={() => void midi.init()}>
          {D.requestAccess}
        </button>
      )}
      <label>
        {D.selectInput}:{' '}
        <select
          value={midi.selectedId ?? ''}
          onChange={(e) => midi.select(e.target.value === '' ? null : e.target.value)}
        >
          <option value="">
            {D.allInputs} ({midi.inputs.length})
          </option>
          {midi.inputs.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
              {i.manufacturer ? ` — ${i.manufacturer}` : ''}
            </option>
          ))}
        </select>
      </label>
      {midi.status === 'ready' && midi.inputs.length > 0 && midi.heldNotes.length === 0 && (
        <p>{D.pressAnyKey}</p>
      )}

      <p>
        {t(D.notesHeld, { notes: held })}
        <br />
        {t(TODO_STRINGS.soundingNotes, { notes: sounding })}
        <br />
        {t(D.sustainPedal, { state: midi.sustain ? D.pedalDown : D.pedalUp })}
      </p>
      <p>
        {t(D.latency, {
          ms: midi.lastLatencyMs === null ? EMPTY : midi.lastLatencyMs.toFixed(1),
        })}{' '}
        (
        {t(TODO_STRINGS.latencyAvg, {
          ms: avgLatency === null ? EMPTY : avgLatency.toFixed(1),
        })}
        )
      </p>

      <label>
        <input type="checkbox" checked={kb} onChange={toggleKb} /> {D.fallbackKeyboard} (
        {D.fallbackHelp})
      </label>
      <br />
      <label>
        <input
          type="checkbox"
          checked={playThrough}
          onChange={(e) => setPlayThrough(e.target.checked)}
        />{' '}
        {TODO_STRINGS.playThrough}
      </label>

      <h3>{D.audioSection}</h3>
      <p>{AUDIO_TEXT[audioStatus]}</p>
      {audioStatus === 'idle' && (
        <button type="button" onClick={() => void ensureAudio()}>
          {TODO_STRINGS.enableAudio}
        </button>
      )}
      <label>
        {TODO_STRINGS.volume}:{' '}
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={vol}
          onChange={(e) => {
            const v = Number(e.target.value);
            setVol(v);
            setVolume(v);
          }}
        />{' '}
        {t(C.percent, { n: Math.round(vol * 100) })}
      </label>
      <div>
        <button type="button" onClick={() => void ensureAudio().then(() => playNote(60))}>
          {D.testSound}
        </button>{' '}
        <button
          type="button"
          onClick={() => void ensureAudio().then(() => playChord([48, 60, 64, 67]))}
        >
          {TODO_STRINGS.testChord}
        </button>{' '}
        <button type="button" onClick={() => playCadence(0)}>
          {TODO_STRINGS.cadenceMajor}
        </button>{' '}
        <button type="button" onClick={() => playCadence(9, 'minor')}>
          {TODO_STRINGS.cadenceMinor}
        </button>{' '}
        <button type="button" onClick={() => void toggleMetro()}>
          {metroOn ? TODO_STRINGS.metronomeOff : t(TODO_STRINGS.metronomeOn, { bpm: METRO_BPM })}
        </button>{' '}
        {metroOn && <span>{t(TODO_STRINGS.beat, { beat })}</span>}{' '}
        <button type="button" onClick={stopAll}>
          {C.stop}
        </button>
      </div>
    </section>
  );
}
