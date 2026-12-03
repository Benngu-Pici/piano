import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  checkpointLaunch,
  earDegreeConfigFromBlock,
  launchedBlock,
} from '@/features/practice/plan';
import { KEY_NAMES, strings, t } from '@/content';
import {
  ALL_DEGREES,
  DEFAULT_EAR_RANGES,
  defaultEarDegreeConfig,
  useEarDegree,
  type DegreeNumber,
  type EarDegreeApi,
  type EarDegreeConfig,
  type EarDegreeFeedback,
  type EarLevel,
  type EarMinorScale,
} from '@/features';
import { midiToLabel } from '@/io';
import { useSettings } from '@/store/settings';
import {
  ArrowRightIcon,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckIcon,
  CrossIcon,
  FlameIcon,
  KeyboardShortcutHint,
  MusicPulseIcon,
  PlayIcon,
  ProgressRing,
  RefreshIcon,
  StatTile,
  StopIcon,
  Tabs,
  TimerIcon,
  Toast,
  Toggle,
  VolumeIcon,
} from '@/ui';
import { cn } from '@/ui/cn';
import {
  degreeFromKeyCode,
  formatMusicalKey,
  hasModifierKey,
  isInteractiveTarget,
  toggleInList,
} from './pageUtils';

const COUNTS: readonly (number | undefined)[] = [10, 20, 50, undefined];

const KEY_MODE_TABS: readonly { value: 'major' | 'minor'; label: string }[] = [
  { value: 'major', label: strings.minor.majorKey },
  { value: 'minor', label: strings.minor.minorKey },
];
const MINOR_SCALES: readonly EarMinorScale[] = ['natural', 'harmonic'];

const LEVEL_TABS: readonly { value: EarLevel; label: string }[] = [
  { value: 'note', label: strings.ear.modes.note },
  { value: 'bass', label: strings.ear.modes.bass },
  { value: 'chord', label: strings.ear.modes.chord },
];

/** Phím tắt: Space = phát lại, 1–7 = trả lời bậc, Enter = bắt đầu/tiếp, Esc = dừng. */
function useEarShortcuts(api: EarDegreeApi) {
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifierKey(e) || isInteractiveTarget(e.target)) return;
      const a = apiRef.current;
      const degree = degreeFromKeyCode(e.code);
      if (degree !== null && a.status === 'running') {
        e.preventDefault();
        a.answer(degree);
      } else if (e.code === 'Space' && a.status === 'running') {
        e.preventDefault();
        a.replay();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        a.next();
      } else if (e.code === 'Escape' && a.status === 'running') {
        e.preventDefault();
        a.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function buildFeedbackSummary(
  feedback: EarDegreeFeedback,
  targetLabel: string,
  degreeLabel: string,
): string {
  if (feedback.status === 'idle') return strings.ear.answerWithKeys;
  const correct = feedback.correctDegree ?? 1;
  const answer = t(strings.ear.answerDegree, {
    degree: degreeLabel,
    name: `${strings.theory.degreeNames[correct]} · ${targetLabel}`,
  });
  if (feedback.skipped) return `${strings.ear.skipped} — ${answer}`;
  if (feedback.status === 'correct') {
    const ms =
      feedback.reactionMs === null
        ? ''
        : ` (${t(strings.common.milliseconds, { n: feedback.reactionMs })})`;
    return `${strings.feedback.correct}${ms} — ${answer}`;
  }
  const given =
    feedback.answeredLabel !== null && feedback.answeredLabel !== String(feedback.answered)
      ? t(strings.ear.outOfScale, { label: feedback.answeredLabel })
      : String(feedback.answered ?? '');
  return `${strings.feedback.wrong} — ${t(strings.feedback.youAnswered, { answer: given })} · ${answer}`;
}

interface SelectChipProps {
  selected: boolean;
  onClick: () => void;
  children: string;
}

function SelectChip({ selected, onClick, children }: SelectChipProps) {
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

export function EarDegreePage() {
  const [params] = useSearchParams();
  const checkpoint = checkpointLaunch(params, 'ear');
  const [config, setConfig] = useState<EarDegreeConfig>(() => {
    const defaults = defaultEarDegreeConfig(
      'note',
      checkpoint ? [] : useSettings.getState().preferredKeys,
    );
    const block = launchedBlock(params, 'earDegree')?.config;
    return block ? earDegreeConfigFromBlock(block, defaults) : defaults;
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
  const ear = useEarDegree(exerciseConfig);
  useEarShortcuts(ear);

  const running = ear.status === 'running';
  const { prompt, feedback, score } = ear;
  const accuracyPct = Math.round(score.accuracy * 100);
  const activeDegrees = config.degrees ?? ALL_DEGREES;
  const currentRange = config.range ?? DEFAULT_EAR_RANGES[config.level];
  const practiceRegionRef = useRef<HTMLElement | null>(null);
  const wasStageReadyRef = useRef(false);
  const stageReady = running && prompt !== null;

  useEffect(() => {
    if (stageReady && !wasStageReadyRef.current) {
      practiceRegionRef.current?.focus({ preventScroll: true });
    }
    wasStageReadyRef.current = stageReady;
  }, [stageReady]);

  const questionHeading =
    config.level === 'bass'
      ? strings.ear.questionBass
      : config.level === 'chord'
        ? strings.ear.questionChord
        : strings.ear.question;

  const statusHeadline = ear.cadencePlaying
    ? strings.ear.playingCadence
    : ear.phase === 'listening'
      ? strings.ear.listen
      : questionHeading;

  const shortcuts = useMemo(() => {
    if (!running) {
      return [{ keys: strings.shortcuts.keys.enter, label: strings.common.start }];
    }
    return [
      { keys: strings.shortcuts.keys.space, label: strings.shortcuts.replay },
      { keys: strings.shortcuts.keys.digits, label: strings.shortcuts.degrees },
      { keys: strings.shortcuts.keys.enter, label: strings.shortcuts.next },
      { keys: strings.shortcuts.keys.esc, label: strings.shortcuts.stop },
    ];
  }, [running]);

  const allKeysSelected = config.keys.length === KEY_NAMES.length;
  const harmonicMinor = prompt?.mode === 'minor' && prompt.minorScale === 'harmonic';

  return (
    <div className="flex flex-col gap-6">
      {/* Header gọn */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-heading font-bold tracking-tight text-fg">
              {strings.ear.title}
            </h1>
            <Badge variant="neutral" size="md">
              {strings.ear.modes[config.level]}
            </Badge>
            {config.mode === 'minor' && (
              <Badge variant="neutral" size="md">
                {config.minorScale === 'harmonic' ? strings.minor.harmonic : strings.minor.natural}
              </Badge>
            )}
            {running && ear.progress.total !== null && (
              <Badge variant="primary" size="md">
                {t(strings.common.question, {
                  current: Math.min(ear.progress.current + 1, ear.progress.total),
                  total: ear.progress.total,
                })}
              </Badge>
            )}
          </div>
          {!running && <p className="mt-1 text-ui-sm text-fg-muted">{strings.ear.subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!running ? (
            <Button
              variant="primary"
              size="lg"
              leftIcon={<PlayIcon size={18} />}
              shortcut={strings.shortcuts.keys.enter}
              disabled={ear.invalidConfig}
              onClick={ear.start}
            >
              {ear.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="md"
              leftIcon={<StopIcon size={17} />}
              shortcut={strings.shortcuts.keys.esc}
              onClick={ear.stop}
            >
              {strings.common.stop}
            </Button>
          )}
        </div>
      </header>

      {/* Thanh điểm */}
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
          value={ear.streak}
          tone={ear.streak >= 5 ? 'hint' : 'neutral'}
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

      {/* Sân khấu nghe bậc khi đang chạy */}
      {running && prompt && (
        <section
          ref={practiceRegionRef}
          tabIndex={-1}
          aria-label={strings.ear.title}
          className="flex flex-col gap-5 focus:outline-none"
        >
          {/* Tone hiện tại cỡ lớn + trạng thái phát câu kết */}
          <div
            className={cn(
              'chord-display-shell relative flex flex-col items-center justify-center rounded-xl border px-6 py-7 text-center shadow-sm transition-colors duration-fast sm:px-10 sm:py-9',
              feedback.status === 'correct'
                ? 'border-correct-border bg-correct-soft'
                : feedback.status === 'wrong'
                  ? 'border-wrong-border bg-wrong-soft'
                  : ear.cadencePlaying
                    ? 'border-active-border bg-active-soft'
                    : 'border-border bg-surface',
            )}
          >
            {/* Dòng trạng thái cố định chiều cao */}
            <div className="mb-3 flex min-h-8 flex-wrap items-center justify-center gap-2">
              {ear.cadencePlaying ? (
                <Badge variant="active" size="md" withStatusIcon>
                  {strings.ear.playingCadence}
                </Badge>
              ) : feedback.status === 'correct' ? (
                <Badge variant="correct" size="md" withStatusIcon>
                  {strings.status.correct}
                </Badge>
              ) : feedback.status === 'wrong' ? (
                <Badge variant="wrong" size="md" withStatusIcon>
                  {strings.status.wrong}
                </Badge>
              ) : (
                <Badge variant="primary" size="md">
                  {strings.ear.modes[prompt.level]}
                </Badge>
              )}

              {prompt.keyChanged && ear.phase === 'listening' && (
                <Badge variant="hint" size="sm" withStatusIcon>
                  {t(strings.ear.keyChanged, { key: prompt.keyDisplay })}
                </Badge>
              )}
            </div>

            {/* Tone hiện tại lớn đọc từ xa 60–80 cm */}
            <p className="text-ui-xs font-mono uppercase tracking-widest text-fg-muted">
              {strings.common.key}
            </p>
            <div className="chord-display-text mt-1 font-display font-extrabold tracking-tight leading-none text-fg select-none">
              {prompt.keyDisplay}
            </div>

            {/* Câu hỏi / trạng thái đang nghe */}
            <p
              data-testid="ear-status"
              className="mt-4 flex items-center justify-center gap-2.5 text-subtitle font-semibold text-fg"
            >
              {(ear.cadencePlaying || ear.phase === 'listening') && (
                <MusicPulseIcon size={24} className="text-active-text shrink-0" />
              )}
              <span>{statusHeadline}</span>
            </p>

            {/* Câu kết định tone (vd i–iv–V7–i ở giọng thứ) */}
            {prompt.cadence.length > 0 && (
              <ol
                aria-label={
                  prompt.mode === 'minor' ? strings.minor.cadence : strings.ear.replayCadence
                }
                data-testid="ear-cadence"
                className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
              >
                {prompt.cadence.map((chord, i) => (
                  <li
                    key={`${chord}-${i}`}
                    className={cn(
                      'min-w-11 rounded-md border px-2.5 py-1 font-display text-base font-bold',
                      ear.cadencePlaying
                        ? 'border-active-border bg-active-soft text-active-text'
                        : 'border-border bg-surface-muted text-fg-muted',
                    )}
                  >
                    {chord}
                  </li>
                ))}
              </ol>
            )}
            {prompt.mode === 'minor' && (
              <p className="mt-3 text-ui-xs leading-relaxed text-fg-muted">
                {prompt.minorScale === 'harmonic'
                  ? `${strings.minor.cadenceHint} · ${strings.minor.leadingTone}`
                  : strings.minor.cadenceHint}
              </p>
            )}
          </div>

          {/* 7 nút bậc lớn (1–7) có phím tắt & trạng thái đúng/sai */}
          <div
            role="group"
            aria-label={strings.ear.degreesLabel}
            className="grid grid-cols-4 gap-2.5 sm:grid-cols-7 sm:gap-3"
          >
            {ALL_DEGREES.map((degree: DegreeNumber) => {
              const inPool = activeDegrees.includes(degree);
              const isCorrectReveal = ear.phase === 'answered' && feedback.correctDegree === degree;
              const isWrongChosen =
                ear.phase === 'answered' &&
                feedback.status === 'wrong' &&
                feedback.answered === degree;

              return (
                <button
                  key={degree}
                  type="button"
                  disabled={ear.phase !== 'answering' || !inPool}
                  onClick={() => ear.answer(degree)}
                  aria-label={`${t(strings.theory.degree, { n: degree })} — ${strings.theory.degreeNames[degree]}`}
                  className={cn(
                    'relative flex min-h-[82px] flex-col items-center justify-center rounded-xl border px-2 py-3 cursor-pointer select-none',
                    'transition-colors duration-instant',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
                    'sm:min-h-[108px]',
                    isCorrectReveal
                      ? 'border-correct-border bg-correct-soft text-correct-text shadow-sm'
                      : isWrongChosen
                        ? 'border-wrong-border bg-wrong-soft text-wrong-text shadow-sm'
                        : inPool
                          ? 'border-border-strong bg-surface text-fg hover:border-primary-border hover:bg-primary-soft/60 disabled:cursor-default disabled:opacity-65'
                          : 'border-border bg-surface-muted text-fg-subtle opacity-35 cursor-not-allowed',
                  )}
                >
                  {/* Nhãn phím tắt nhỏ ở góc */}
                  <kbd
                    aria-hidden="true"
                    className="absolute right-2 top-2 hidden rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-fg-muted sm:inline-flex"
                  >
                    {degree}
                  </kbd>

                  {/* Icon trạng thái nếu đã trả lời */}
                  {isCorrectReveal && (
                    <span className="absolute left-2 top-2 text-correct-text">
                      <CheckIcon size={16} />
                    </span>
                  )}
                  {isWrongChosen && (
                    <span className="absolute left-2 top-2 text-wrong-text">
                      <CrossIcon size={16} />
                    </span>
                  )}

                  <span className="font-display text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">
                    {degree === 7 && harmonicMinor
                      ? '♯7'
                      : t(strings.ear.degreeButton, { n: degree })}
                  </span>
                  <span className="mt-1.5 text-ui-xs font-medium text-fg-muted truncate max-w-full">
                    {strings.theory.solfege[degree]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Phản hồi đúng/sai trực tiếp */}
          <div
            data-testid="ear-feedback"
            aria-live="polite"
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-lg border px-4 py-3 text-base font-medium transition-colors duration-instant',
              feedback.status === 'correct'
                ? 'border-correct-border bg-correct-soft text-correct-text'
                : feedback.status === 'wrong'
                  ? 'border-wrong-border bg-wrong-soft text-wrong-text'
                  : 'border-border bg-surface text-fg-muted',
            )}
          >
            {feedback.status === 'correct' && <CheckIcon size={20} className="shrink-0" />}
            {feedback.status === 'wrong' && <CrossIcon size={20} className="shrink-0" />}
            <span>{buildFeedbackSummary(feedback, prompt.targetLabel, prompt.degreeLabel)}</span>
          </div>

          {/* Nút điều khiển phát lại & chuyển câu */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="md"
                leftIcon={<VolumeIcon size={17} />}
                shortcut={strings.shortcuts.keys.space}
                onClick={ear.replay}
              >
                {strings.ear.replayQuestion}
              </Button>
              <Button
                variant="outline"
                size="md"
                leftIcon={<RefreshIcon size={17} />}
                onClick={ear.replayCadence}
              >
                {strings.ear.replayCadence}
              </Button>
              <Button
                variant="primary"
                size="md"
                rightIcon={<ArrowRightIcon size={17} />}
                shortcut={strings.shortcuts.keys.enter}
                onClick={ear.next}
              >
                {strings.common.next}
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* Tổng kết phiên tập */}
      {ear.status === 'finished' && (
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
              disabled={ear.invalidConfig}
              onClick={ear.start}
            >
              {strings.common.tryAgainSession}
            </Button>
          </div>

          {ear.history.length > 0 && (
            <div className="border-t border-border pt-4">
              <h3 className="mb-2.5 text-ui-xs font-mono uppercase tracking-wider text-fg-muted">
                {strings.common.recentHistory}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {ear.history.map((item, idx) => (
                  <li key={`${item.promptId}-${idx}`}>
                    <Badge variant={item.ok ? 'correct' : 'wrong'} size="sm" withStatusIcon>
                      {item.keyDisplay} · {t(strings.theory.degree, { n: item.degree })}
                      {item.answered !== null && !item.ok ? ` (${item.answered})` : ''}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Bảng cấu hình — ẩn khi đang tập */}
      {!running && !checkpoint && (
        <Card padding="md" className="flex flex-col gap-6">
          <CardHeader className="mb-0">
            <div>
              <CardTitle as="h2">{strings.common.settings}</CardTitle>
              <CardDescription>{strings.ear.subtitle}</CardDescription>
            </div>
          </CardHeader>

          {ear.invalidConfig && <Toast variant="wrong" title={strings.ear.noSelection} />}

          {/* Chọn chế độ (note / bass / chord) */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-base font-semibold text-fg">{strings.ear.modeLabel}</span>
              <span className="font-mono text-ui-xs text-fg-muted">
                {t(strings.ear.range, {
                  low: midiToLabel(currentRange.low),
                  high: midiToLabel(currentRange.high),
                })}
              </span>
            </div>
            <Tabs
              items={LEVEL_TABS}
              value={config.level}
              onChange={(level) => setConfig((prev) => ({ ...prev, level, range: undefined }))}
              ariaLabel={strings.ear.modeLabel}
              fullWidth
            />
          </div>

          {/* Giọng trưởng / thứ (T-125) */}
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <span className="text-base font-semibold text-fg">{strings.minor.keyMode}</span>
            <Tabs
              items={KEY_MODE_TABS}
              value={config.mode}
              onChange={(mode) => setConfig((prev) => ({ ...prev, mode }))}
              ariaLabel={strings.minor.keyMode}
              fullWidth
            />
            {config.mode === 'minor' && (
              <fieldset className="flex flex-col gap-2.5">
                <legend className="mb-2.5 text-ui-sm font-semibold text-fg">
                  {strings.minor.scaleLabel}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {MINOR_SCALES.map((sc) => (
                    <SelectChip
                      key={sc}
                      selected={(config.minorScale ?? 'natural') === sc}
                      onClick={() => setConfig((prev) => ({ ...prev, minorScale: sc }))}
                    >
                      {strings.minor[sc]}
                    </SelectChip>
                  ))}
                </div>
                <p className="text-ui-xs leading-relaxed text-fg-muted">
                  {config.minorScale === 'harmonic'
                    ? `${strings.minor.cadenceHint} · ${strings.minor.leadingTone}`
                    : strings.minor.cadenceHint}
                </p>
              </fieldset>
            )}
          </div>

          {/* Các tone được hỏi */}
          <div className="border-t border-border pt-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.ear.keysPool}
              </legend>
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
                  <SelectChip
                    key={k}
                    selected={config.keys.includes(k)}
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, keys: toggleInList(prev.keys, k) }))
                    }
                  >
                    {formatMusicalKey(k)}
                  </SelectChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Các bậc được hỏi */}
          <div className="border-t border-border pt-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.ear.degreesLabel}
              </legend>
              <div className="flex flex-wrap gap-2">
                {ALL_DEGREES.map((d) => (
                  <SelectChip
                    key={d}
                    selected={activeDegrees.includes(d)}
                    onClick={() =>
                      setConfig((prev) => {
                        const current = prev.degrees ?? ALL_DEGREES;
                        return { ...prev, degrees: toggleInList(current, d) };
                      })
                    }
                  >
                    {`${d} · ${strings.theory.solfege[d]}`}
                  </SelectChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Số câu & Tự chuyển câu */}
          <div className="grid grid-cols-1 gap-5 border-t border-border pt-5 sm:grid-cols-2 sm:items-center">
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-base font-semibold text-fg">
                {strings.drill.questionCount}
              </legend>
              <div className="flex flex-wrap gap-2">
                {COUNTS.map((n) => (
                  <SelectChip
                    key={n ?? 'endless'}
                    selected={config.count === n}
                    onClick={() => setConfig((prev) => ({ ...prev, count: n }))}
                  >
                    {n === undefined ? strings.ear.endless : String(n)}
                  </SelectChip>
                ))}
              </div>
            </fieldset>

            <Toggle
              checked={config.autoNext}
              onChange={(autoNext) => setConfig((prev) => ({ ...prev, autoNext }))}
              label={strings.ear.autoNext}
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

      {ear.storageError && <Toast variant="wrong" title={strings.errors.storageFailed} />}

      {/* Phím tắt */}
      <div className="flex justify-end">
        <KeyboardShortcutHint items={shortcuts} compact />
      </div>
    </div>
  );
}
