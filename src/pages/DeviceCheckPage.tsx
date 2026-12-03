import { useInputSource } from '@/features/inputSource/useInputSource';
import { MicSection } from '@/io/DeviceCheck';
import { InputSourceSelect } from './InputSourceSelect';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { strings, t } from '@/content';
import {
  KEYBOARD_MAP,
  audio,
  createMetronome,
  disableKeyboardFallback,
  enableKeyboardFallback,
  getKeyboardOctave,
  heldNotes,
  isKeyboardFallbackEnabled,
  midiBus,
  midiStats,
  midiToLabel,
  useMidiInput,
  type AudioStatus,
  type Metronome,
  type MidiInputInfo,
  type MidiStatus,
} from '@/io';
import { KEY_RANGES, useSettings, type KeyCount } from '@/store/settings';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  KeyboardIcon,
  MetronomeIcon,
  PianoKeyboard,
  PlayIcon,
  PlugIcon,
  RefreshIcon,
  Select,
  Slider,
  StatTile,
  StopIcon,
  Tabs,
  TimerIcon,
  Toast,
  Toggle,
  VolumeIcon,
} from '@/ui';
import { cn } from '@/ui/cn';

const D = strings.device;
const isMicSelected = () => useSettings.getState().inputSource === 'mic';
const C = strings.common;
const METRO_BPM = 80;
const EMPTY = '—';

const KEYBOARD_SIZE_TABS = [
  { value: '61', label: strings.piano.size61 },
  { value: '76', label: strings.piano.size76 },
  { value: '88', label: strings.piano.size88 },
] as const;

const AUDIO_TEXT: Record<AudioStatus, string> = {
  idle: D.audioLocked,
  loading: D.soundLoading,
  ready: D.soundReady,
  fallback: D.soundFallback,
};

function resolveMidiStatusLabel(
  status: MidiStatus,
  inputs: readonly MidiInputInfo[],
  selectedId: string | null,
): { text: string; variant: 'correct' | 'wrong' | 'hint' | 'neutral' | 'active' } {
  switch (status) {
    case 'idle':
      return { text: D.statusIdle, variant: 'neutral' };
    case 'requesting':
      return { text: D.statusRequesting, variant: 'active' };
    case 'denied':
      return { text: D.statusDenied, variant: 'wrong' };
    case 'unsupported':
      return { text: D.statusUnsupported, variant: 'wrong' };
    case 'ready': {
      if (inputs.length === 0) return { text: D.statusNoDevice, variant: 'hint' };
      const selected = inputs.find((i) => i.id === selectedId);
      const name = selected ? selected.name : inputs.map((i) => i.name).join(', ');
      return { text: t(D.statusConnected, { name }), variant: 'correct' };
    }
  }
}

/**
 * Tách riêng phần lắng nghe `heldNotes` / `soundingNotes` / độ trễ để các panel cài đặt âm thanh
 * và bảng phím không bị re-render theo từng sự kiện MIDI.
 */
const DeviceLiveKeyboard = memo(function DeviceLiveKeyboard({
  playThrough,
}: {
  playThrough: boolean;
}) {
  const midi = useMidiInput();
  const keyCount = useSettings((s) => s.keyCount);
  const setKeyCount = useSettings((s) => s.setKeyCount);
  const showNoteNames = useSettings((s) => s.showNoteNames);
  const setShowNoteNames = useSettings((s) => s.setShowNoteNames);

  const [avgLatency, setAvgLatency] = useState<number | null>(null);
  const [mouseNotes, setMouseNotes] = useState<Set<number>>(() => new Set());
  const [detectedRange, setDetectedRange] = useState<{ low: number; high: number } | null>(null);
  const mouseStopsRef = useRef<Map<number, () => void>>(new Map());

  // Theo dõi độ trễ trung bình gần đây (mỗi 500 ms)
  useEffect(() => {
    const id = window.setInterval(() => {
      const arr = midiStats.recentLatencies;
      setAvgLatency(arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // Ghi nhận phím thấp nhất & cao nhất từng bấm để kiểm tra số phím
  useEffect(() => {
    if (midi.heldNotes.length === 0) return;
    const min = midi.heldNotes[0];
    const max = midi.heldNotes[midi.heldNotes.length - 1];
    if (min === undefined || max === undefined) return;
    setDetectedRange((prev) => {
      if (!prev) return { low: min, high: max };
      const nextLow = Math.min(prev.low, min);
      const nextHigh = Math.max(prev.high, max);
      return nextLow === prev.low && nextHigh === prev.high
        ? prev
        : { low: nextLow, high: nextHigh };
    });
  }, [midi.heldNotes]);

  // Phát tiếng piano khi bấm phím MIDI / bàn phím máy tính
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
        stops.set(e.note, audio.playNote(e.note, 4, { velocity: e.velocity ?? 80 }));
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
    const stops = mouseStopsRef.current;
    return () => {
      for (const stop of stops.values()) stop();
      stops.clear();
    };
  }, []);

  const handleVirtualKeyDown = useCallback((note: number) => {
    setMouseNotes((prev) => {
      const next = new Set(prev);
      next.add(note);
      return next;
    });
    void audio.ensureAudio().then(() => {
      mouseStopsRef.current.get(note)?.();
      mouseStopsRef.current.set(note, audio.playNote(note, 2.5, { velocity: 88 }));
    });
  }, []);

  const handleVirtualKeyUp = useCallback((note: number) => {
    setMouseNotes((prev) => {
      if (!prev.has(note)) return prev;
      const next = new Set(prev);
      next.delete(note);
      return next;
    });
    mouseStopsRef.current.get(note)?.();
    mouseStopsRef.current.delete(note);
  }, []);

  const activeNotes = useMemo(() => {
    if (mouseNotes.size === 0) return midi.heldNotes;
    const merged = new Set<number>(midi.heldNotes);
    for (const n of mouseNotes) merged.add(n);
    return merged;
  }, [midi.heldNotes, mouseNotes]);

  const sustainedOnly = useMemo(() => {
    if (!midi.sustain || midi.soundingNotes.length === 0) return [];
    const heldSet = new Set(midi.heldNotes);
    return midi.soundingNotes.filter((n) => !heldSet.has(n));
  }, [midi.sustain, midi.soundingNotes, midi.heldNotes]);

  const heldText = midi.heldNotes.length > 0 ? midi.heldNotes.map(midiToLabel).join(' · ') : EMPTY;
  const soundingText =
    midi.soundingNotes.length > 0 ? midi.soundingNotes.map(midiToLabel).join(' · ') : EMPTY;

  return (
    <Card padding="md" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <CardTitle as="h2">{strings.piano.ariaLabel}</CardTitle>
          <CardDescription>
            {midi.status === 'ready' && midi.inputs.length > 0 && midi.heldNotes.length === 0
              ? D.pressAnyKey
              : D.rangeCheck}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Toggle
            size="sm"
            checked={showNoteNames}
            onChange={setShowNoteNames}
            label={strings.piano.showNoteNames}
          />
          <Tabs
            items={KEYBOARD_SIZE_TABS}
            value={String(keyCount)}
            onChange={(v) => setKeyCount(Number(v) as KeyCount)}
            ariaLabel={strings.settings.keyCount}
          />
        </div>
      </div>

      <PianoKeyboard
        range={KEY_RANGES[keyCount]}
        activeNotes={activeNotes}
        hintNotes={sustainedOnly}
        showNoteNames={showNoteNames}
        onKeyDown={handleVirtualKeyDown}
        onKeyUp={handleVirtualKeyUp}
      />

      {/* Chỉ số trực tiếp: đang giữ, pedal, độ trễ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label={strings.status.active}
          value={heldText}
          tone={midi.heldNotes.length > 0 ? 'primary' : 'neutral'}
          hint={t(D.soundingNotes, { notes: soundingText })}
          className="p-4"
        />
        <StatTile
          label={D.status}
          value={t(D.sustainPedal, { state: midi.sustain ? D.pedalDown : D.pedalUp })}
          tone={midi.sustain ? 'hint' : 'neutral'}
          hint={
            detectedRange
              ? t(D.rangeDetected, {
                  low: midiToLabel(detectedRange.low),
                  high: midiToLabel(detectedRange.high),
                })
              : D.rangeCheck
          }
          className="p-4"
        />
        <StatTile
          label={t(D.latency, {
            ms: midi.lastLatencyMs === null ? EMPTY : midi.lastLatencyMs.toFixed(1),
          })}
          value={
            midi.lastLatencyMs === null
              ? EMPTY
              : t(C.milliseconds, { n: midi.lastLatencyMs.toFixed(1) })
          }
          tone={
            midi.lastLatencyMs === null ? 'neutral' : midi.lastLatencyMs <= 20 ? 'correct' : 'hint'
          }
          hint={t(D.latencyAvg, { ms: avgLatency === null ? EMPTY : avgLatency.toFixed(1) })}
          icon={<TimerIcon size={17} />}
          className="p-4"
        />
      </div>
    </Card>
  );
});

export function DeviceCheckPage() {
  const { deviceCheckMicProps } = useInputSource();
  const midi = useMidiInput({ trackNotes: false });
  const volume = useSettings((s) => s.volume);
  const setSettingsVolume = useSettings((s) => s.setVolume);
  const keyboardFallback = useSettings((s) => s.keyboardFallback);
  const setSettingsKeyboardFallback = useSettings((s) => s.setKeyboardFallback);
  const setMidiInputId = useSettings((s) => s.setMidiInputId);

  const [audioStatus, setAudioStatus] = useState<AudioStatus>(() => audio.getAudioStatus());
  const [playThrough, setPlayThrough] = useState(true);
  const [metroOn, setMetroOn] = useState(false);
  const [beat, setBeat] = useState<string>('');
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [octave, setOctave] = useState<number>(() => getKeyboardOctave() ?? 4);
  const metroRef = useRef<Metronome | null>(null);

  useEffect(() => audio.onAudioStatus(setAudioStatus), []);

  useEffect(
    () => () => {
      metroRef.current?.stop();
    },
    [],
  );

  // Đồng bộ quãng tám khi bấm Z / X trong lúc bật fallback bàn phím
  useEffect(() => {
    if (!keyboardFallback) return;
    const syncOctave = (e: KeyboardEvent) => {
      if (e.code === 'KeyZ' || e.code === 'KeyX') {
        window.setTimeout(() => {
          const current = getKeyboardOctave();
          if (current !== null) setOctave(current);
        }, 0);
      }
    };
    window.addEventListener('keydown', syncOctave);
    return () => window.removeEventListener('keydown', syncOctave);
  }, [keyboardFallback]);

  const handleToggleFallback = (next: boolean) => {
    setSettingsKeyboardFallback(next);
    if (next) {
      if (!isKeyboardFallbackEnabled()) {
        enableKeyboardFallback({ octave, onOctaveChange: setOctave });
      }
      setOctave(getKeyboardOctave() ?? 4);
    } else if (isKeyboardFallbackEnabled()) {
      disableKeyboardFallback();
    }
  };

  const handleSelectInput = (val: string) => {
    const nextId = val === '' ? null : val;
    midi.select(nextId);
    setMidiInputId(nextId);
  };

  const handleVolumeChange = (pct: number) => {
    const normalized = Math.max(0, Math.min(1, pct / 100));
    setSettingsVolume(normalized);
    audio.setVolume(normalized);
  };

  const handleToggleMetro = async () => {
    await audio.ensureAudio();
    if (!metroRef.current) {
      metroRef.current = createMetronome({
        bpm: METRO_BPM,
        beatsPerBar: 4,
        onTick: (tick) => {
          setBeat(`${tick.bar + 1}.${tick.beat + 1}`);
          setActiveBeatIdx(tick.beat);
        },
      });
    }
    if (metroOn) {
      metroRef.current.stop();
      setActiveBeatIdx(-1);
    } else {
      metroRef.current.start();
    }
    setMetroOn(!metroOn);
  };

  const handleStopAll = () => {
    audio.stopAll();
    if (metroOn && metroRef.current) {
      metroRef.current.stop();
      setMetroOn(false);
      setActiveBeatIdx(-1);
    }
  };

  const statusInfo = resolveMidiStatusLabel(midi.status, midi.inputs, midi.selectedId);
  const inputOptions = useMemo(
    () => [
      { value: '', label: `${D.allInputs} (${midi.inputs.length})` },
      ...midi.inputs.map((inp) => ({
        value: inp.id,
        label: inp.manufacturer ? `${inp.name} — ${inp.manufacturer}` : inp.name,
      })),
    ],
    [midi.inputs],
  );

  const whiteKeys = useMemo(() => KEYBOARD_MAP.filter((k) => !k.black), []);
  const blackKeys = useMemo(() => KEYBOARD_MAP.filter((k) => k.black), []);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-heading font-bold tracking-tight text-fg">{D.title}</h1>
          <p className="mt-1 text-ui-sm text-fg-muted">{D.subtitle}</p>
        </div>
        <Badge variant={statusInfo.variant} size="md" withStatusIcon>
          {statusInfo.text}
        </Badge>
      </header>

      {/* Thông báo lỗi MIDI nếu có */}
      {midi.status === 'unsupported' && (
        <Toast
          variant="wrong"
          title={D.statusUnsupported}
          description={strings.errors.midiUnsupported}
        />
      )}
      {midi.status === 'denied' && (
        <Toast
          variant="wrong"
          title={D.statusDenied}
          description={strings.errors.midiPermissionDenied}
        />
      )}
      {midi.error && midi.status !== 'unsupported' && midi.status !== 'denied' && (
        <Toast variant="wrong" title={t(D.error, { error: midi.error })} />
      )}

      {/* Bàn phím trực tiếp & đo độ trễ (tách riêng re-render) */}
      <DeviceLiveKeyboard playThrough={playThrough} />
      <Card className="flex flex-col items-start gap-4 [&_button]:rounded-md [&_button]:border [&_button]:border-border-strong [&_button]:px-3 [&_button]:py-2 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-semibold">
        <InputSourceSelect calibration />
        <MicSection {...deviceCheckMicProps} keepMicRunning={isMicSelected} />
      </Card>

      {/* 2 cột: Thiết bị MIDI + Âm thanh & Metronome */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Kết nối MIDI */}
        <Card padding="md" className="flex flex-col gap-5">
          <CardHeader className="mb-0">
            <div className="flex items-center gap-2.5">
              <PlugIcon size={20} className="text-primary-text" />
              <CardTitle as="h2">{D.midiSection}</CardTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshIcon size={15} />}
              onClick={() => void midi.init()}
            >
              {midi.status === 'idle' || midi.status === 'denied' ? D.requestAccess : D.rescan}
            </Button>
          </CardHeader>

          <Select
            label={D.selectInput}
            options={inputOptions}
            value={midi.selectedId ?? ''}
            onChange={handleSelectInput}
            hint={midi.inputs.length === 0 ? strings.errors.midiNoDevice : undefined}
          />

          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <Toggle
              checked={playThrough}
              onChange={setPlayThrough}
              label={D.playThrough}
              description={D.soundReady}
            />
            <Toggle
              checked={keyboardFallback}
              onChange={handleToggleFallback}
              label={D.fallbackKeyboard}
              description={D.fallbackHelp}
            />
          </div>
        </Card>

        {/* Âm thanh & Metronome */}
        <Card padding="md" className="flex flex-col gap-5">
          <CardHeader className="mb-0">
            <div className="flex items-center gap-2.5">
              <VolumeIcon size={20} className="text-primary-text" />
              <div>
                <CardTitle as="h2">{D.audioSection}</CardTitle>
                <CardDescription>{AUDIO_TEXT[audioStatus]}</CardDescription>
              </div>
            </div>
            {audioStatus === 'idle' && (
              <Button variant="primary" size="sm" onClick={() => void audio.ensureAudio()}>
                {D.enableAudio}
              </Button>
            )}
          </CardHeader>

          <Slider
            label={D.volume}
            min={0}
            max={100}
            step={1}
            value={Math.round(volume * 100)}
            onChange={handleVolumeChange}
            valueLabel={t(C.percent, { n: Math.round(volume * 100) })}
          />

          <div className="flex flex-wrap gap-2.5 border-t border-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<PlayIcon size={15} />}
              onClick={() => void audio.ensureAudio().then(() => audio.playNote(60))}
            >
              {D.testSound}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<PlayIcon size={15} />}
              onClick={() => void audio.ensureAudio().then(() => audio.playChord([48, 60, 64, 67]))}
            >
              {D.testChord}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void audio.ensureAudio().then(() => audio.playCadence(0))}
            >
              {D.cadenceMajor}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void audio.ensureAudio().then(() => audio.playCadence(9, 'minor'))}
            >
              {D.cadenceMinor}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="flex items-center gap-3">
              <Button
                variant={metroOn ? 'danger' : 'primary'}
                size="sm"
                leftIcon={metroOn ? <StopIcon size={15} /> : <MetronomeIcon size={16} />}
                onClick={() => void handleToggleMetro()}
              >
                {metroOn ? D.metronomeOff : t(D.metronomeOn, { bpm: METRO_BPM })}
              </Button>
              <Button variant="ghost" size="sm" onClick={handleStopAll}>
                {C.stop}
              </Button>
            </div>

            {metroOn && (
              <div className="flex items-center gap-2.5" aria-live="off">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={cn(
                        'h-2.5 w-2.5 rounded-full transition-colors duration-instant',
                        activeBeatIdx === idx
                          ? idx === 0
                            ? 'bg-primary'
                            : 'bg-active'
                          : 'bg-surface-muted border border-border',
                      )}
                    />
                  ))}
                </div>
                <span className="font-mono text-ui-xs text-fg-muted tabular-nums">
                  {t(D.beat, { beat: beat || '1.1' })}
                </span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Bảng phím máy tính (KEYBOARD_MAP) */}
      <Card padding="md" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyboardIcon size={20} className="text-primary-text" />
            <div>
              <CardTitle as="h2">{D.keyboardMapTitle}</CardTitle>
              <CardDescription>{strings.shortcuts.octave}</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={keyboardFallback ? 'correct' : 'neutral'} size="sm" withStatusIcon>
              {keyboardFallback ? C.on : C.off}
            </Badge>
            <Badge variant="primary" size="sm">
              {t(D.octaveCurrent, { octave })}
            </Badge>
          </div>
        </div>

        {/* Hàng phím đen & hàng phím trắng từ KEYBOARD_MAP */}
        <div className="flex flex-col gap-3 overflow-x-auto pb-1">
          <div className="flex min-w-max items-center gap-2 pl-6">
            {blackKeys.map((item) => {
              const midiNote = (octave + 1) * 12 + item.offset;
              return (
                <div
                  key={item.code}
                  className="flex min-w-[54px] flex-col items-center rounded-md border border-border-strong bg-surface-elevated px-2.5 py-2 text-center"
                >
                  <kbd className="font-mono text-ui-sm font-bold text-fg">{item.label}</kbd>
                  <span className="mt-0.5 font-mono text-ui-xs text-fg-muted">
                    {midiToLabel(midiNote)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex min-w-max items-center gap-2">
            {whiteKeys.map((item) => {
              const midiNote = (octave + 1) * 12 + item.offset;
              return (
                <div
                  key={item.code}
                  className="flex min-w-[54px] flex-col items-center rounded-md border border-border bg-surface-muted px-2.5 py-2 text-center"
                >
                  <kbd className="font-mono text-ui-sm font-bold text-fg">{item.label}</kbd>
                  <span className="mt-0.5 font-mono text-ui-xs text-primary-text">
                    {midiToLabel(midiNote)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Mẹo xử lý sự cố */}
      <Card variant="muted" padding="md" className="flex flex-col gap-3">
        <CardTitle as="h2" className="text-lg">
          {D.tipsTitle}
        </CardTitle>
        <ul className="grid grid-cols-1 gap-2 text-ui-sm text-fg-muted sm:grid-cols-2">
          {D.tips.map((tip) => (
            <li key={tip} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
              />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
