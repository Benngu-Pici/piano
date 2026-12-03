import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KEY_NAMES, patterns, songProtocol, strings, t, type KeyName } from '@/content';
import { keyToString, parseChordSymbol, prettyKey, transpose, transposeKey } from '@/engine';
import { launchedBlock } from '@/features/practice/plan';
import { createSong } from '@/features/songs/library';
import {
  createMetronome,
  createTapTempo,
  ensureAudio,
  METER_PRESETS,
  startDrone,
  stopDrone,
  type MeterName,
  type Metronome,
} from '@/io';
import { Button, Card, Select } from '@/ui';

const copy = strings.protocol;
const inputClass = 'min-h-11 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-fg';
const METER_OPTIONS = (Object.keys(METER_PRESETS) as MeterName[]).map((value) => ({
  value,
  label: value,
}));

export function SongProtocolPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rhythm = launchedBlock(params, 'rhythm')?.config;
  const pattern = patterns.find((item) => item.id === rhythm?.patternId);
  const [step, setStep] = useState(0);
  const [tonic, setTonic] = useState<KeyName>('C');
  const [mode, setMode] = useState<'major' | 'minor'>('major');
  const [bpm, setBpm] = useState(rhythm?.bpm ?? 80);
  const [slow, setSlow] = useState(false);
  const [meter, setMeter] = useState<MeterName>('4/4');
  const [drone, setDrone] = useState(false);
  const [metroOn, setMetroOn] = useState(false);
  const [taps, setTaps] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [bass, setBass] = useState('');
  const [chords, setChords] = useState('');
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [tap] = useState(createTapTempo);
  const metro = useRef<Metronome | null>(null);
  const operation = useRef({ drone: 0, metro: 0 });
  const current = songProtocol[step];
  const key = `${tonic}${mode === 'minor' ? 'm' : ''}`;
  const targetKey = transposeKey(key, offset);
  const workingBpm = Math.round(bpm * (slow ? 0.7 : 1));
  const symbols = chords
    .trim()
    .split(/[\s|]+/)
    .filter(Boolean);
  const chordText = symbols.map((symbol) => `[${symbol}]`).join(' ');
  const canSave =
    Boolean(title.trim()) &&
    symbols.length > 0 &&
    symbols.every((symbol) => parseChordSymbol(symbol) !== null);

  useEffect(
    () => () => {
      operation.current.drone += 1;
      operation.current.metro += 1;
      stopDrone();
      metro.current?.stop();
    },
    [],
  );

  useEffect(() => {
    const preset = METER_PRESETS[meter];
    metro.current?.setMeter(preset.beatsPerBar, preset.subdivision);
    metro.current?.setBpm(workingBpm);
  }, [meter, workingBpm]);

  function changeTonic(value: KeyName) {
    setTonic(value);
    setOffset(0);
    if (drone) startDrone(value);
  }

  async function toggleAudio(tool: 'drone' | 'metro') {
    const token = ++operation.current[tool];
    if (tool === 'drone' && drone) {
      stopDrone();
      setDrone(false);
      return;
    }
    if (tool === 'metro' && metroOn) {
      metro.current?.stop();
      setMetroOn(false);
      return;
    }
    try {
      await ensureAudio();
      if (token !== operation.current[tool]) return;
      if (tool === 'drone') {
        startDrone(tonic);
        setDrone(true);
      } else {
        metro.current ??= createMetronome({ bpm: workingBpm, ...METER_PRESETS[meter] });
        metro.current.start();
        setMetroOn(true);
      }
    } catch {
      setError(strings.errors.audioUnsupported);
    }
  }

  async function saveSong() {
    if (!canSave || saving) return;
    setSaving(true);
    setError('');
    try {
      const bassNotes = bass.replace(/[{}\r\n]/g, ' ').trim();
      const lines = [`{key: ${key}}`, `{tempo: ${Math.round(bpm)}}`, `{time: ${meter}}`];
      if (bassNotes) lines.push(`{comment: Bậc bass: ${bassNotes}}`);
      lines.push(chordText);
      const song = await createSong({
        title,
        artist: '',
        chordpro: transpose(lines.join('\n'), offset),
      });
      navigate(`/songs/${song.id}`);
    } catch {
      setError('Chưa lưu được bài. Kiểm tra lại hợp âm và thử lại.');
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="space-y-2">
        <h1 className="font-display text-heading font-bold">{copy.title}</h1>
        <p className="text-fg-muted">{copy.subtitle}</p>
      </header>
      <Card className="space-y-4">
        {current ? (
          <>
            <p className="text-sm text-primary-text">
              {t(copy.stepOf, { current: step + 1, total: songProtocol.length })}
            </p>
            <h2 className="font-display text-xl font-semibold">{current.title}</h2>
            <p>{current.instruction}</p>
            <p className="text-sm text-fg-muted">{current.tip}</p>
          </>
        ) : (
          <h2 className="font-display text-xl font-semibold">Đã xong sáu bước</h2>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>
            {copy.prevStep}
          </Button>
          {current && <Button onClick={() => setStep(step + 1)}>{copy.markDone}</Button>}
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-display text-xl font-semibold">{copy.drone}</h2>
          <div className="grid grid-cols-2 gap-2">
            <Select
              label="Chủ âm"
              value={tonic}
              options={KEY_NAMES.map((value) => ({ value, label: value }))}
              onChange={changeTonic}
            />
            <Select
              label="Giọng"
              value={mode}
              options={[
                { value: 'major', label: 'Trưởng' },
                { value: 'minor', label: 'Thứ' },
              ]}
              onChange={setMode}
            />
          </div>
          <Button
            variant="secondary"
            aria-pressed={drone}
            onClick={() => void toggleAudio('drone')}
          >
            {drone ? copy.droneOff : copy.droneOn}
          </Button>
        </Card>
        <Card className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Metronome</h2>
          {pattern && <p className="text-sm text-fg-muted">{pattern.name}</p>}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1.5">
              BPM
              <input
                className={inputClass}
                type="number"
                min={30}
                max={200}
                value={bpm}
                onChange={(e) => {
                  const value = e.target.valueAsNumber;
                  if (Number.isFinite(value)) setBpm(value);
                }}
                onBlur={() => setBpm(Math.min(200, Math.max(30, bpm)))}
              />
            </label>
            <Select label="Nhịp" value={meter} options={METER_OPTIONS} onChange={setMeter} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const value = tap.tap(performance.now());
                setTaps(value);
                if (value !== null) setBpm(Math.min(200, Math.max(30, Math.round(value))));
              }}
            >
              {copy.tapTempo}
            </Button>
            <Button variant="secondary" aria-pressed={slow} onClick={() => setSlow(!slow)}>
              70%
            </Button>
            <Button aria-pressed={metroOn} onClick={() => void toggleAudio('metro')}>
              {metroOn ? 'Dừng nhịp' : 'Phát nhịp'}
            </Button>
          </div>
          <p className="text-sm text-fg-muted" aria-live="polite">
            {taps === null ? 'Gõ ít nhất 4 phách đều để đo tempo.' : `Đo được ${taps} BPM`}
            {slow && ` · Đang đặt ${workingBpm} BPM`}
          </p>
        </Card>
      </div>
      <Card className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Vòng hợp âm và tone đệm</h2>
        <label className="block space-y-1">
          <span>Tên bài</span>
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span>{copy.bassField}</span>
          <input
            className={inputClass}
            value={bass}
            onChange={(e) => setBass(e.target.value)}
            placeholder="1 5 6 4"
          />
        </label>
        <label className="block space-y-1">
          <span>{copy.chordsField}</span>
          <input
            className={inputClass}
            value={chords}
            onChange={(e) => setChords(e.target.value)}
            placeholder="C G Am F"
          />
        </label>
        {symbols.length > 0 && !symbols.every((symbol) => parseChordSymbol(symbol)) && (
          <p className="text-sm text-wrong-text">
            Tách các hợp âm bằng dấu cách hoặc dấu |, ví dụ C G/B Am F.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            aria-label="Hạ một nửa cung"
            onClick={() => setOffset(offset - 1)}
            disabled={offset <= -11}
          >
            −1
          </Button>
          <span className="font-semibold">{prettyKey(targetKey)}</span>
          <Button
            variant="secondary"
            aria-label="Nâng một nửa cung"
            onClick={() => setOffset(offset + 1)}
            disabled={offset >= 11}
          >
            +1
          </Button>
          <Button variant="ghost" onClick={() => setOffset(0)} disabled={!offset}>
            Về tone gốc
          </Button>
        </div>
        {chordText && (
          <p className="break-words font-mono text-sm text-primary-text">
            {transpose(chordText, offset, { key: keyToString(targetKey) })
              .replaceAll('[', '')
              .replaceAll(']', '')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-wrong-text">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!canSave || saving} onClick={() => void saveSong()}>
            {copy.saveToSongs}
          </Button>
          <Link className="text-primary-text underline" to="/songs">
            {strings.nav.songs}
          </Link>
        </div>
      </Card>
    </section>
  );
}
