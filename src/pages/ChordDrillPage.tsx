import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  checkpointLaunch,
  chordDrillConfigFromBlock,
  launchedBlock,
} from '@/features/practice/plan';
import { useTouchPiano } from './useTouchPiano';
import { Link } from 'react-router-dom';
import { CHORD_QUALITIES, KEY_NAMES, strings, t, type ChordQuality } from '@/content';
import {
  chordDrillFeedbackMessage,
  defaultChordDrillConfig,
  useChordDrill,
  type ChordDrillApi,
  type ChordDrillConfig,
  type ChordDrillFeedback,
  type ChordDrillPrompt,
  type ChordSequenceConfig,
  type ChordSequenceState,
  type DrillInversion,
} from '@/features';
import { isKeyboardFallbackEnabled, midiToLabel, useMidiInput } from '@/io';
import { KEY_RANGES, useSettings } from '@/store/settings';
import {
  ArrowRightIcon,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckIcon,
  ChordDisplay,
  CrossIcon,
  FlameIcon,
  KeyboardShortcutHint,
  LightbulbIcon,
  PianoKeyboard,
  PlayIcon,
  ProgressRing,
  StatTile,
  StopIcon,
  TimerIcon,
  Toast,
  Toggle,
  type ChordDisplayStatus,
} from '@/ui';
import { cn } from '@/ui/cn';
import {
  ChordSequenceDetails,
  ChordSequenceStrip,
  ChordSequenceSummary,
} from './ChordSequencePanel';
import { formatMusicalKey, hasModifierKey, isInteractiveTarget, toggleInList } from './pageUtils';
import { TouchQualityCard } from './TouchQualityCard';

const INVERSIONS: readonly DrillInversion[] = [0, 1, 2, 3];
const COUNTS: readonly (number | undefined)[] = [10, 20, 50, undefined];
const TIME_LIMITS: readonly (number | undefined)[] = [undefined, 3000, 5000, 10000];
const EMPTY_NOTES: readonly number[] = [];
const SEQUENCE_LENGTHS: readonly (ChordSequenceConfig['length'] | undefined)[] = [
  undefined,
  2,
  3,
  4,
];

/** Phím tắt toàn màn hình: Enter = bắt đầu/tiếp, Esc = dừng, H = gợi ý (tắt khi bật fallback). */
function useDrillShortcuts(api: ChordDrillApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifierKey(e) || isInteractiveTarget(e.target)) return;
      const a = apiRef.current;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        a.next();
      } else if (e.code === 'Escape' && a.status === 'running') {
        e.preventDefault();
        a.stop();
      } else if (e.code === 'KeyH' && a.status === 'running' && !isKeyboardFallbackEnabled()) {
        e.preventDefault();
        a.hint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/**
 * Tách riêng phần lắng nghe `heldNotes` từ MIDI để cả trang ChordDrillPage không re-render
 * theo từng sự kiện MIDI (PianoKeyboard đã memo từng phím).
 */
const LiveDrillKeyboard = memo(function LiveDrillKeyboard({
  feedback,
  prompt,
  hintShown,
  hintMidi,
}: {
  feedback: ChordDrillFeedback;
  prompt: ChordDrillPrompt | null;
  hintShown: boolean;
  /** Nốt gợi ý thay cho `prompt.targetMidi` (nối hợp âm: thế bấm mượt nhất / gợi ý đang xem). */
  hintMidi?: readonly number[];
}) {
  const midi = useMidiInput();
  const keyCount = useSettings((s) => s.keyCount);
  const showNoteNames = useSettings((s) => s.showNoteNames);
  const touchSource = useSettings((s) => s.inputSource === 'touch');
  const touch = useTouchPiano(touchSource && Boolean(prompt));
  const range = touchSource ? { low: 48, high: 79 } : KEY_RANGES[keyCount];

  const { correctNotes, wrongNotes, hintNotes } = useMemo(() => {
    const hint = hintMidi ?? (hintShown && prompt ? prompt.targetMidi : EMPTY_NOTES);
    if (feedback.status === 'correct') {
      // Nối hợp âm: gợi ý thế bấm hợp âm kế được ưu tiên hơn màu "đúng" của hợp âm vừa đàn
      // (nốt chung cần giữ vẫn hiện là gợi ý).
      const hintSet = new Set(hint);
      const correct =
        hintMidi && hint.length > 0
          ? feedback.played.filter((n) => !hintSet.has(n))
          : feedback.played;
      return { correctNotes: correct, wrongNotes: EMPTY_NOTES, hintNotes: hint };
    }
    if (feedback.status === 'wrong' && feedback.played.length > 0) {
      if (feedback.reason === 'wrong-inversion') {
        return {
          correctNotes: feedback.played.slice(1),
          wrongNotes: feedback.played.slice(0, 1),
          hintNotes: hint,
        };
      }
      const extraPcs = new Set(feedback.extra);
      const wrong = feedback.played.filter((n) => extraPcs.has(n % 12));
      const correct = feedback.played.filter((n) => !extraPcs.has(n % 12));
      return { correctNotes: correct, wrongNotes: wrong, hintNotes: hint };
    }
    return { correctNotes: EMPTY_NOTES, wrongNotes: EMPTY_NOTES, hintNotes: hint };
  }, [feedback, prompt, hintShown, hintMidi]);

  const heldText = useMemo(
    () => (midi.heldNotes.length > 0 ? midi.heldNotes.map(midiToLabel).join(' · ') : '—'),
    [midi.heldNotes],
  );

  return (
    <section aria-label={strings.piano.ariaLabel} className="flex flex-col gap-2.5">
      <PianoKeyboard
        range={range}
        activeNotes={midi.heldNotes}
        correctNotes={correctNotes}
        wrongNotes={wrongNotes}
        hintNotes={hintNotes}
        showNoteNames={showNoteNames}
        {...touch}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-ui-xs text-fg-muted">
        <span className="font-mono tabular-nums">
          {t(strings.device.notesHeld, { notes: heldText })}
        </span>
        <span className="font-mono">{strings.settings.keyCountRanges[keyCount]}</span>
      </div>
    </section>
  );
});

const MidiMissingNotice = memo(function MidiMissingNotice() {
  const midi = useMidiInput({ trackNotes: false });
  const keyboardFallback = useSettings((s) => s.keyboardFallback);
  if (keyboardFallback || (midi.status === 'ready' && midi.inputs.length > 0)) return null;

  return (
    <Toast
      variant="hint"
      title={strings.home.deviceWarning}
      action={
        <Link
          to="/device"
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-ui-xs font-medium text-fg',
            'hover:bg-surface-elevated transition-colors duration-fast',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          <span>{strings.home.checkDevice}</span>
          <ArrowRightIcon size={14} />
        </Link>
      }
    />
  );
});

interface ChoiceChipProps {
  selected: boolean;
  onClick: () => void;
  children: string;
}

function ChoiceChip({ selected, onClick, children }: ChoiceChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 py-2 text-ui-sm font-medium cursor-pointer select-none',
        'transition-colors duration-fast',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg',
        selected
          ? 'border-primary-border bg-primary-soft text-primary-text font-semibold'
          : 'border-border bg-surface-muted text-fg-muted hover:border-border-strong hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

export function ChordDrillPage() {
  const [params] = useSearchParams();
  const checkpoint = checkpointLaunch(params, 'drill');
  const [config, setConfig] = useState<ChordDrillConfig>(() => {
    const defaults = defaultChordDrillConfig(
      checkpoint ? [] : useSettings.getState().preferredKeys,
    );
    const block = launchedBlock(params, 'chordDrill')?.config;
    return block ? chordDrillConfigFromBlock(block, defaults) : defaults;
  });
  const checkpointCount = checkpoint?.count;
  const checkpointWeek = checkpoint?.week.index;
  const exerciseConfig = useMemo(
    () =>
      checkpointCount
        ? { ...config, count: checkpointCount, checkpointWeek, adaptive: false }
        : config,
    [config, checkpointCount, checkpointWeek],
  );
  const keyboardFallback = useSettings((s) => s.keyboardFallback);
  const inputIsMidi = useSettings((s) => s.inputSource === 'midi');
  const drill = useChordDrill(exerciseConfig);
  useDrillShortcuts(drill);

  const running = drill.status === 'running';
  const { prompt, feedback, score } = drill;
  const accuracyPct = Math.round(score.accuracy * 100);
  const practiceRegionRef = useRef<HTMLElement | null>(null);
  const wasStageReadyRef = useRef(false);
  const stageReady = running && prompt !== null;
  const seq = drill.sequence;
  const touchEnabled = exerciseConfig.touchQuality === true;

  // Chuỗi vừa xong được giữ lại để người học kịp đọc kết quả khi drill tự sang chuỗi mới.
  const [lastDone, setLastDone] = useState<ChordSequenceState | null>(null);
  if (seq?.complete && lastDone !== seq) setLastDone(seq);
  if (!running && lastDone !== null) setLastDone(null);
  const seqHasResults = seq?.steps.some((step) => step.voiceLeading !== null) ?? false;
  const detailsSeq = seq && (seqHasResults || !lastDone) ? seq : lastDone;

  // "Xem gợi ý thế bấm" của một lần đổi hợp âm → tô trên bàn phím (gắn với chuỗi đang xem).
  const [preview, setPreview] = useState<{
    seqId: string;
    key: string;
    notes: readonly number[];
  } | null>(null);
  const activePreview = preview && detailsSeq && preview.seqId === detailsSeq.id ? preview : null;
  const detailsSeqId = detailsSeq?.id ?? null;
  const handlePreview = useCallback(
    (key: string | null, notes: readonly number[]) => {
      setPreview(key && detailsSeqId ? { seqId: detailsSeqId, key, notes } : null);
    },
    [detailsSeqId],
  );
  const seqHint = seq?.hint;
  const hintMidi = useMemo<readonly number[] | undefined>(() => {
    if (activePreview) return activePreview.notes;
    if (seqHint && seqHint.length > 0) return drill.hintShown ? seqHint : EMPTY_NOTES;
    return undefined;
  }, [activePreview, seqHint, drill.hintShown]);

  useEffect(() => {
    if (stageReady && !wasStageReadyRef.current) {
      practiceRegionRef.current?.focus({ preventScroll: true });
    }
    wasStageReadyRef.current = stageReady;
  }, [stageReady]);

  // Nối hợp âm: "đúng" của hợp âm vừa đàn không tô lên hợp âm kế tiếp đang chờ.
  const chainWaiting = seq !== null && !seq.complete;
  const displayStatus: ChordDisplayStatus =
    feedback.status === 'correct' && !chainWaiting
      ? 'correct'
      : feedback.status === 'wrong'
        ? 'wrong'
        : drill.hintShown
          ? 'hint'
          : 'idle';

  const feedbackText =
    feedback.status === 'idle' ? strings.drill.waiting : chordDrillFeedbackMessage(feedback);

  const shortcuts = useMemo(() => {
    const items: Array<{ keys: string; label: string }> = [
      {
        keys: strings.shortcuts.keys.enter,
        label: running ? strings.shortcuts.next : strings.common.start,
      },
    ];
    if (running && !keyboardFallback) {
      items.push({ keys: strings.shortcuts.keys.hint, label: strings.shortcuts.hintAction });
    }
    if (running) {
      items.push({ keys: strings.shortcuts.keys.esc, label: strings.shortcuts.stop });
    }
    return items;
  }, [running, keyboardFallback]);

  const allKeysSelected = config.keys.length === KEY_NAMES.length;

  return (
    <div className="flex flex-col gap-6">
      {/* Header gọn */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-heading font-bold tracking-tight text-fg">
              {strings.drill.title}
            </h1>
            {running && drill.progress.total !== null && (
              <Badge variant="primary" size="md">
                {t(strings.common.question, {
                  current: Math.min(drill.progress.current + 1, drill.progress.total),
                  total: drill.progress.total,
                })}
              </Badge>
            )}
            {running && drill.progress.total === null && (
              <Badge variant="primary" size="md">
                {t(strings.common.correctCount, { n: score.correct, total: score.total })}
              </Badge>
            )}
          </div>
          {!running && <p className="mt-1 text-ui-sm text-fg-muted">{strings.drill.subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!running ? (
            <Button
              variant="primary"
              size="lg"
              leftIcon={<PlayIcon size={18} />}
              shortcut={strings.shortcuts.keys.enter}
              disabled={drill.invalidConfig}
              onClick={drill.start}
            >
              {drill.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="md"
              leftIcon={<StopIcon size={17} />}
              shortcut={strings.shortcuts.keys.esc}
              onClick={drill.stop}
            >
              {strings.common.stop}
            </Button>
          )}
        </div>
      </header>

      {/* Thanh điểm: Đúng, Chuỗi, Phản xạ TB */}
      <section aria-label={strings.common.score} className="grid grid-cols-3 gap-3 sm:gap-4">
        <StatTile
          label={strings.common.accuracy}
          value={score.total > 0 ? t(strings.common.percent, { n: accuracyPct }) : '—'}
          tone={score.total > 0 ? (accuracyPct >= 80 ? 'correct' : 'primary') : 'neutral'}
          delta={
            score.total > 0
              ? t(strings.common.correctCount, { n: score.correct, total: score.total })
              : undefined
          }
          icon={<CheckIcon size={17} />}
          className="p-3.5 sm:p-5"
        />
        <StatTile
          label={strings.common.streak}
          value={drill.streak}
          tone={drill.streak >= 5 ? 'hint' : 'neutral'}
          hint={
            score.bestStreak > 0
              ? t(strings.feedback.streakCount, { n: score.bestStreak })
              : undefined
          }
          icon={<FlameIcon size={17} />}
          className="p-3.5 sm:p-5"
        />
        <StatTile
          label={strings.common.reactionTime}
          value={
            score.avgReactionMs !== null
              ? t(strings.common.milliseconds, { n: score.avgReactionMs })
              : '—'
          }
          tone={score.avgReactionMs !== null ? 'primary' : 'neutral'}
          icon={<TimerIcon size={17} />}
          className="p-3.5 sm:p-5"
        />
      </section>

      {/* Sân khấu tập chính */}
      {running && prompt && (
        <section
          ref={practiceRegionRef}
          tabIndex={-1}
          aria-label={strings.drill.prompt}
          className="flex flex-col gap-4 focus:outline-none"
        >
          {seq && <ChordSequenceStrip seq={seq} />}

          <ChordDisplay
            symbol={prompt.display}
            inversionLabel={seq ? undefined : prompt.inversionLabel}
            degreeLabel={seq ? seq.steps[seq.current]?.token : prompt.keyContext}
            status={displayStatus}
          />

          {/* Dải phản hồi trực tiếp — cố định chiều cao tối thiểu để không giật layout */}
          <div
            data-testid="drill-feedback"
            aria-live="polite"
            className={cn(
              'flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors duration-instant',
              feedback.status === 'correct'
                ? 'border-correct-border bg-correct-soft text-correct-text'
                : feedback.status === 'wrong'
                  ? 'border-wrong-border bg-wrong-soft text-wrong-text'
                  : drill.hintShown
                    ? 'border-hint-border bg-hint-soft text-hint-text'
                    : 'border-border bg-surface text-fg-muted',
            )}
          >
            <div className="flex items-center gap-2.5 text-base font-medium">
              {feedback.status === 'correct' && <CheckIcon size={20} />}
              {feedback.status === 'wrong' && <CrossIcon size={20} />}
              {feedback.status === 'idle' && drill.hintShown && <LightbulbIcon size={20} />}
              <span>{feedbackText}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-ui-sm">
              {drill.hintShown && (
                <Badge variant="hint" withStatusIcon>
                  {seq && seq.hintNames.length > 0
                    ? t(strings.voiceLeading.suggestionValue, {
                        voicing: seq.hintNames.join(' · '),
                      })
                    : t(strings.drill.hintText, { notes: prompt.noteNames.join(' · ') })}
                </Badge>
              )}
              {feedback.played.length > 0 && (
                <span className="font-mono text-ui-xs text-fg-muted">
                  {t(strings.drill.played, {
                    notes: feedback.played.map(midiToLabel).join(' '),
                  })}
                </span>
              )}
            </div>
          </div>

          {/* Nút thao tác nhanh trong phiên */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                size="md"
                leftIcon={<LightbulbIcon size={17} />}
                shortcut={keyboardFallback ? undefined : strings.shortcuts.keys.hint}
                onClick={drill.hint}
              >
                {seq ? strings.voiceLeading.suggestion : strings.common.hint}
              </Button>
              <Button
                variant="secondary"
                size="md"
                rightIcon={<ArrowRightIcon size={17} />}
                shortcut={strings.shortcuts.keys.enter}
                onClick={drill.next}
              >
                {strings.common.next}
              </Button>
            </div>
            {keyboardFallback && (
              <p className="text-ui-xs text-fg-muted">{strings.drill.hintDisabledByFallback}</p>
            )}
          </div>

          {detailsSeq && (
            <Card padding="md" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-fg">
                  {strings.voiceLeading.title}
                </h2>
                <span className="text-ui-xs text-fg-muted">{strings.voiceLeading.instruction}</span>
              </div>
              <ChordSequenceDetails
                seq={detailsSeq}
                previewKey={activePreview?.key ?? null}
                onPreview={handlePreview}
              />
            </Card>
          )}
        </section>
      )}

      {/* Tổng kết sau khi hoàn thành phiên */}
      {drill.status === 'finished' && (
        <Card variant="elevated" padding="md" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-5">
              <ProgressRing
                value={accuracyPct}
                size={96}
                strokeWidth={8}
                tone={accuracyPct >= 80 ? 'correct' : 'primary'}
                sublabel={strings.common.accuracy}
              />
              <div>
                <Badge variant="correct" withStatusIcon size="sm">
                  {strings.common.sessionDone}
                </Badge>
                <h2 className="mt-2 font-display text-2xl font-bold text-fg">
                  {strings.common.sessionSummary}
                </h2>
                <p className="mt-1 text-ui-sm text-fg-muted">
                  {t(strings.common.correctCount, { n: score.correct, total: score.total })}
                  {score.avgReactionMs !== null &&
                    ` · ${t(strings.common.averageTime, { ms: score.avgReactionMs })}`}
                </p>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              leftIcon={<PlayIcon size={18} />}
              shortcut={strings.shortcuts.keys.enter}
              disabled={drill.invalidConfig}
              onClick={drill.start}
            >
              {strings.common.tryAgainSession}
            </Button>
          </div>

          {drill.sequenceStats && <ChordSequenceSummary stats={drill.sequenceStats} />}

          {drill.history.length > 0 && (
            <div className="border-t border-border pt-4">
              <h3 className="mb-2.5 text-ui-xs font-mono uppercase tracking-wider text-fg-muted">
                {strings.common.recentHistory}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {drill.history.map((item, idx) => (
                  <li key={`${item.promptId}-${idx}`}>
                    <Badge variant={item.ok ? 'correct' : 'wrong'} size="sm" withStatusIcon>
                      {item.display}
                      {item.inversion > 0 ? ` · ${strings.theory.inversions[item.inversion]}` : ''}
                      {item.reactionMs !== null
                        ? ` (${t(strings.common.milliseconds, { n: item.reactionMs })})`
                        : ''}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Bàn phím piano trực tiếp (tách riêng re-render theo heldNotes) */}
      <LiveDrillKeyboard
        feedback={feedback}
        prompt={prompt}
        hintShown={drill.hintShown}
        hintMidi={hintMidi}
      />

      {/* Chất lượng tiếng đàn (T-126) — chỉ số liệu khi nguồn là MIDI */}
      {touchEnabled && (running || drill.status === 'finished') && (
        <TouchQualityCard touch={drill.touch} />
      )}

      {/* Cảnh báo thiết bị MIDI */}
      <MidiMissingNotice />

      {/* Panel cấu hình — CHỈ HIỆN khi status !== 'running' */}
      {!running && !checkpoint && (
        <Card padding="md" className="flex flex-col gap-6">
          <CardHeader className="mb-0">
            <div>
              <CardTitle as="h2">{strings.drill.setupTitle}</CardTitle>
              <CardDescription>{strings.drill.subtitle}</CardDescription>
            </div>
          </CardHeader>

          {drill.invalidConfig && <Toast variant="wrong" title={strings.drill.noSelection} />}

          {/* Tone */}
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-base font-semibold text-fg">{strings.drill.keys}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={allKeysSelected ? 'secondary' : 'outline'}
                size="sm"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    keys: allKeysSelected ? [] : [...KEY_NAMES],
                  }))
                }
              >
                {strings.drill.allKeys}
              </Button>
              {KEY_NAMES.map((k) => (
                <ChoiceChip
                  key={k}
                  selected={config.keys.includes(k)}
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, keys: toggleInList(prev.keys, k) }))
                  }
                >
                  {formatMusicalKey(k)}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>

          {/* Nối hợp âm (T-125) */}
          <div className="border-t border-border pt-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.voiceLeading.lengthLabel}
              </legend>
              <div className="flex flex-wrap gap-2">
                {SEQUENCE_LENGTHS.map((n) => (
                  <ChoiceChip
                    key={n ?? 'off'}
                    selected={config.sequence?.length === n}
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        sequence: n === undefined ? undefined : { ...prev.sequence, length: n },
                      }))
                    }
                  >
                    {n === undefined
                      ? strings.common.off
                      : t(strings.voiceLeading.lengthValue, { n })}
                  </ChoiceChip>
                ))}
              </div>
              <p className="text-ui-xs leading-relaxed text-fg-muted">
                {config.sequence
                  ? strings.voiceLeading.instructionLong
                  : strings.voiceLeading.subtitle}
              </p>
            </fieldset>
          </div>

          {/* Loại hợp âm (bỏ qua khi nối hợp âm) */}
          <div className="border-t border-border pt-5">
            <fieldset
              disabled={config.sequence !== undefined}
              className="flex flex-col gap-3 disabled:opacity-50"
            >
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.drill.qualities}
              </legend>
              <div className="flex flex-wrap gap-2">
                {CHORD_QUALITIES.map((q: ChordQuality) => (
                  <ChoiceChip
                    key={q}
                    selected={config.qualities.includes(q)}
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, qualities: toggleInList(prev.qualities, q) }))
                    }
                  >
                    {strings.theory.qualitySymbols[q]}
                  </ChoiceChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Thế đảo (bỏ qua khi nối hợp âm) */}
          <div className="border-t border-border pt-5">
            <fieldset
              disabled={config.sequence !== undefined}
              className="flex flex-col gap-3 disabled:opacity-50"
            >
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.drill.inversions}
              </legend>
              <div className="flex flex-wrap gap-2">
                {INVERSIONS.map((inv) => (
                  <ChoiceChip
                    key={inv}
                    selected={config.inversions.includes(inv)}
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        inversions: toggleInList(prev.inversions, inv),
                      }))
                    }
                  >
                    {strings.theory.inversionsLong[inv]}
                  </ChoiceChip>
                ))}
              </div>
              <p className="text-ui-xs text-fg-muted leading-relaxed">
                {strings.drill.inversionNote}
              </p>
            </fieldset>
          </div>

          {/* Số câu & Giới hạn thời gian */}
          <div className="grid grid-cols-1 gap-5 border-t border-border pt-5 sm:grid-cols-2">
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-base font-semibold text-fg">
                {strings.drill.questionCount}
              </legend>
              <div className="flex flex-wrap gap-2">
                {COUNTS.map((n) => (
                  <ChoiceChip
                    key={n ?? 'endless'}
                    selected={config.count === n}
                    onClick={() => setConfig((prev) => ({ ...prev, count: n }))}
                  >
                    {n === undefined ? strings.drill.endless : String(n)}
                  </ChoiceChip>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-base font-semibold text-fg">
                {strings.drill.timeLimit}
              </legend>
              <div className="flex flex-wrap gap-2">
                {TIME_LIMITS.map((ms) => (
                  <ChoiceChip
                    key={ms ?? 'none'}
                    selected={config.timeLimitMs === ms}
                    onClick={() => setConfig((prev) => ({ ...prev, timeLimitMs: ms }))}
                  >
                    {ms === undefined
                      ? strings.drill.noLimit
                      : t(strings.common.seconds, { n: ms / 1000 })}
                  </ChoiceChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Chất lượng tiếng đàn (T-126) */}
          <div className="border-t border-border pt-5">
            <Toggle
              checked={config.touchQuality === true}
              onChange={(touchQuality) => setConfig((prev) => ({ ...prev, touchQuality }))}
              label={strings.touch.title}
              description={inputIsMidi ? strings.touch.midiOnly : strings.touch.midiOnlyHint}
            />
          </div>
        </Card>
      )}

      {checkpoint && !running && (
        <Card className="space-y-1">
          <CardTitle as="h2">{strings.checkpoint.title}</CardTitle>
          <p className="text-sm text-fg-muted">
            Tuần {checkpoint.week.index} · {checkpoint.count} câu
          </p>
        </Card>
      )}

      {drill.storageError && <Toast variant="wrong" title={strings.errors.storageFailed} />}

      {/* Phím tắt góc màn hình tập */}
      <div className="flex justify-end">
        <KeyboardShortcutHint items={shortcuts} compact />
      </div>
    </div>
  );
}
