import { useEffect, useRef, useState } from 'react';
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
import { midiStats } from './midiInput';
import { midiToLabel } from './noteName';
import { useMidiInput } from './useMidiInput';

const STATUS_VI: Record<string, string> = {
  idle: 'Chưa kết nối',
  requesting: 'Đang xin quyền MIDI…',
  ready: 'Sẵn sàng',
  denied: 'Bị từ chối quyền MIDI',
  unsupported: 'Trình duyệt không hỗ trợ Web MIDI (dùng Chrome/Edge)',
};

const AUDIO_VI: Record<AudioStatus, string> = {
  idle: 'Chưa bật âm thanh',
  loading: 'Đang tải tiếng piano…',
  ready: 'Piano mẫu sẵn sàng',
  fallback: 'Dùng âm dự phòng (không tải được mẫu)',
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
        bpm: 80,
        beatsPerBar: 4,
        onTick: (t) => setBeat(`${t.bar + 1}.${t.beat + 1}`),
      });
    }
    if (metroOn) metro.current.stop();
    else metro.current.start();
    setMetroOn(!metroOn);
  };

  return (
    <section>
      <h2>Kiểm tra thiết bị</h2>

      <h3>MIDI</h3>
      <p>Trạng thái: {STATUS_VI[midi.status] ?? midi.status}</p>
      {midi.error && <p>Lỗi: {midi.error}</p>}
      {(midi.status === 'idle' || midi.status === 'denied') && (
        <button type="button" onClick={() => void midi.init()}>
          Kết nối MIDI
        </button>
      )}
      <label>
        Thiết bị:{' '}
        <select
          value={midi.selectedId ?? ''}
          onChange={(e) => midi.select(e.target.value === '' ? null : e.target.value)}
        >
          <option value="">Tất cả thiết bị ({midi.inputs.length})</option>
          {midi.inputs.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
              {i.manufacturer ? ` — ${i.manufacturer}` : ''}
            </option>
          ))}
        </select>
      </label>
      {midi.status === 'ready' && midi.inputs.length === 0 && (
        <p>Chưa thấy đàn. Cắm cáp USB — trang sẽ tự nhận.</p>
      )}

      <p>
        Nốt đang giữ: {midi.heldNotes.map(midiToLabel).join(' ') || '—'}
        <br />
        Nốt đang kêu (tính pedal): {midi.soundingNotes.map(midiToLabel).join(' ') || '—'}
        <br />
        Pedal: {midi.sustain ? 'đạp' : 'nhả'}
      </p>
      <p>
        Độ trễ event: {midi.lastLatencyMs === null ? '—' : `${midi.lastLatencyMs.toFixed(1)} ms`}{' '}
        (TB 50 event: {avgLatency === null ? '—' : `${avgLatency.toFixed(1)} ms`})
      </p>

      <label>
        <input type="checkbox" checked={kb} onChange={toggleKb} /> Dùng bàn phím máy tính (A S D F G
        H J K L ; = phím trắng, W E T Y U O P = phím đen, Z/X = đổi quãng tám)
      </label>
      <br />
      <label>
        <input
          type="checkbox"
          checked={playThrough}
          onChange={(e) => setPlayThrough(e.target.checked)}
        />{' '}
        Phát tiếng khi bấm
      </label>

      <h3>Âm thanh</h3>
      <p>{AUDIO_VI[audioStatus]}</p>
      {audioStatus === 'idle' && (
        <button type="button" onClick={() => void ensureAudio()}>
          Bật âm thanh
        </button>
      )}
      <label>
        Âm lượng:{' '}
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
        {Math.round(vol * 100)}%
      </label>
      <div>
        <button type="button" onClick={() => void ensureAudio().then(() => playNote(60))}>
          Phát C4
        </button>{' '}
        <button
          type="button"
          onClick={() => void ensureAudio().then(() => playChord([48, 60, 64, 67]))}
        >
          Phát hợp âm C
        </button>{' '}
        <button type="button" onClick={() => playCadence(0)}>
          Cadence C trưởng
        </button>{' '}
        <button type="button" onClick={() => playCadence(9, 'minor')}>
          Cadence A thứ
        </button>{' '}
        <button type="button" onClick={() => void toggleMetro()}>
          {metroOn ? 'Tắt metronome' : 'Bật metronome 80'}
        </button>{' '}
        {metroOn && <span>Phách: {beat}</span>}{' '}
        <button type="button" onClick={stopAll}>
          Dừng
        </button>
      </div>
    </section>
  );
}
