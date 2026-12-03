import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import {
  calibrateTuning,
  getMicState,
  measureNoiseFloor,
  startMic,
  stopMic,
  subscribeMicState,
  type MicOptions,
  type MicStatus,
} from './mic/micInput';
import { midiToLabel } from './noteName';
import { useMidiInput } from './useMidiInput';

const D = strings.device;

/**
 * TODO(content-curator): chuyển các chuỗi này vào strings.vi.ts → strings.device.* rồi xóa hằng
 * này (io không sở hữu src/content).
 */
const TODO_IO_STRINGS = {
  micSection: 'Micro (đàn cơ / organ)',
  micOn: 'Bật micro',
  micOff: 'Tắt micro',
  micStatusIdle: 'Micro đang tắt',
  micStatusRequesting: 'Đang xin quyền dùng micro…',
  micStatusRunning: 'Đang nghe qua micro',
  micStatusDenied: 'Quyền micro bị từ chối',
  micStatusUnsupported: 'Trình duyệt không hỗ trợ micro',
  micStatusError: 'Lỗi micro: {error}',
  micHearing: 'Đang nghe: {note} ({cents} cent)',
  micNothing: 'Chưa nghe thấy nốt nào',
  micLevel: 'Mức âm: {db} dB',
  micSuppressed: 'Tạm ngừng nghe khi app đang phát tiếng',
  micMeasureNoise: 'Đo nhiễu',
  micMeasuringNoise: 'Giữ yên lặng 1 giây…',
  micNoiseResult: 'Nhiễu nền: {db} dB',
  micCalibrate: 'Chỉnh dây chuẩn',
  micCalibrating: 'Đánh vài nốt đơn trong 2 giây…',
  micTuningResult: 'Đàn lệch {cents} cent so với chuẩn A440',
  micTuningFailed: 'Chưa nghe rõ nốt nào, hãy thử lại và đánh to hơn',
  micHeadphoneTip: 'Nên dùng tai nghe để micro không nghe nhầm tiếng loa',
} as const;
const M = TODO_IO_STRINGS;

function micStatusText(status: MicStatus, error: string | null): string {
  switch (status) {
    case 'idle':
      return M.micStatusIdle;
    case 'requesting':
      return M.micStatusRequesting;
    case 'running':
      return M.micStatusRunning;
    case 'denied':
      return M.micStatusDenied;
    case 'unsupported':
      return M.micStatusUnsupported;
    case 'error':
      return t(M.micStatusError, { error: error ?? '' });
  }
}

const toDb = (rms: number) => (20 * Math.log10(Math.max(rms, 1e-9))).toFixed(0);
const C = strings.common;

const METRO_BPM = 80;
const EMPTY = '—';

function midiStatusText(
  status: MidiStatus,
  inputs: readonly MidiInputInfo[],
  selectedId: string | null,
): string {
  switch (status) {
    case 'idle':
      return D.statusIdle;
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

export interface DeviceCheckRawProps {
  /**
   * Trạng thái fallback bàn phím do nơi khác quản lý (vd. store settings).
   * Khi truyền vào cùng `onKeyboardFallbackChange`, toggle là controlled: chỉ báo lên,
   * không tự bật/tắt fallback (effect của store sẽ làm).
   */
  keyboardFallback?: boolean;
  onKeyboardFallbackChange?: (on: boolean) => void;
  /** Tùy chọn micro đã lưu (tuningCents, noiseFloor…) — settings store truyền vào. */
  micOptions?: MicOptions;
  /** Báo kết quả "Đo nhiễu" để caller lưu (RMS tuyến tính). */
  onMicNoiseFloor?: (noiseFloor: number) => void;
  /** Báo kết quả "Chỉnh dây chuẩn" để caller lưu (cent so với A440). */
  onMicTuning?: (tuningCents: number) => void;
}

function MicSection({
  micOptions,
  onMicNoiseFloor,
  onMicTuning,
}: Pick<DeviceCheckRawProps, 'micOptions' | 'onMicNoiseFloor' | 'onMicTuning'>) {
  const mic = useSyncExternalStore(subscribeMicState, getMicState);
  const [result, setResult] = useState<string>('');
  const running = mic.status === 'running';

  useEffect(() => () => stopMic(), []);

  const toggle = () => {
    if (running) stopMic();
    else void startMic(micOptions);
  };
  const noise = () => {
    setResult(M.micMeasuringNoise);
    measureNoiseFloor().then(
      (v) => {
        setResult(t(M.micNoiseResult, { db: toDb(v) }));
        onMicNoiseFloor?.(v);
      },
      () => setResult(''),
    );
  };
  const tune = () => {
    setResult(M.micCalibrating);
    calibrateTuning().then(
      (r) => {
        if (!r) {
          setResult(M.micTuningFailed);
          return;
        }
        setResult(t(M.micTuningResult, { cents: r.cents.toFixed(1) }));
        onMicTuning?.(r.cents);
      },
      () => setResult(''),
    );
  };

  const hearing =
    mic.pitchNote !== null && mic.cents !== null
      ? t(M.micHearing, {
          note: midiToLabel(mic.pitchNote),
          cents: `${mic.cents >= 0 ? '+' : ''}${mic.cents.toFixed(0)}`,
        })
      : M.micNothing;

  return (
    <>
      <h3>{M.micSection}</h3>
      <p>
        {D.status}: {micStatusText(mic.status, mic.error)}
      </p>
      <button type="button" onClick={toggle} disabled={mic.status === 'requesting'}>
        {running ? M.micOff : M.micOn}
      </button>
      {running && (
        <>
          <p>
            {hearing}
            {mic.note !== null && ` — noteon ${midiToLabel(mic.note)}`}
            <br />
            {t(M.micLevel, { db: toDb(mic.level) })}{' '}
            <meter min={-80} max={0} value={Math.max(-80, mic.levelDb)} />
            {mic.suppressed && (
              <>
                <br />
                {M.micSuppressed}
              </>
            )}
          </p>
          <button type="button" onClick={noise} disabled={mic.calibrating !== null}>
            {M.micMeasureNoise}
          </button>{' '}
          <button type="button" onClick={tune} disabled={mic.calibrating !== null}>
            {M.micCalibrate}
          </button>{' '}
          <span>{result}</span>
        </>
      )}
      <p>{M.micHeadphoneTip}</p>
    </>
  );
}

/** Màn hình kiểm tra thiết bị — bản thô, không style (AG-Designer làm sau). */
export function DeviceCheckRaw({
  keyboardFallback,
  onKeyboardFallbackChange,
  micOptions,
  onMicNoiseFloor,
  onMicTuning,
}: DeviceCheckRawProps = {}) {
  const midi = useMidiInput();
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(getAudioStatus());
  const [vol, setVol] = useState(getVolume());
  const [localKb, setLocalKb] = useState(isKeyboardFallbackEnabled());
  const controlled = onKeyboardFallbackChange !== undefined;
  const kb = controlled ? (keyboardFallback ?? isKeyboardFallbackEnabled()) : localKb;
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
      // Không phát lại nốt nghe từ micro (tiếng đàn thật đã kêu; phát lại sẽ tự tắt micro).
      if (e.source === 'mic') return;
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
    const next = !kb;
    if (controlled) {
      onKeyboardFallbackChange(next);
      return;
    }
    if (next) enableKeyboardFallback();
    else disableKeyboardFallback();
    setLocalKb(next);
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
      {midi.error && <p>{t(D.error, { error: midi.error })}</p>}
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
        {t(D.soundingNotes, { notes: sounding })}
        <br />
        {t(D.sustainPedal, { state: midi.sustain ? D.pedalDown : D.pedalUp })}
      </p>
      <p>
        {t(D.latency, {
          ms: midi.lastLatencyMs === null ? EMPTY : midi.lastLatencyMs.toFixed(1),
        })}{' '}
        (
        {t(D.latencyAvg, {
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
        {D.playThrough}
      </label>

      <h3>{D.audioSection}</h3>
      <p>{AUDIO_TEXT[audioStatus]}</p>
      {audioStatus === 'idle' && (
        <button type="button" onClick={() => void ensureAudio()}>
          {D.enableAudio}
        </button>
      )}
      <label>
        {D.volume}:{' '}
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
          {D.testChord}
        </button>{' '}
        <button type="button" onClick={() => playCadence(0)}>
          {D.cadenceMajor}
        </button>{' '}
        <button type="button" onClick={() => playCadence(9, 'minor')}>
          {D.cadenceMinor}
        </button>{' '}
        <button type="button" onClick={() => void toggleMetro()}>
          {metroOn ? D.metronomeOff : t(D.metronomeOn, { bpm: METRO_BPM })}
        </button>{' '}
        {metroOn && <span>{t(D.beat, { beat })}</span>}{' '}
        <button type="button" onClick={stopAll}>
          {C.stop}
        </button>
      </div>

      <MicSection
        micOptions={micOptions}
        onMicNoiseFloor={onMicNoiseFloor}
        onMicTuning={onMicTuning}
      />
    </section>
  );
}
