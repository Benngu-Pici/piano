import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  checkpointLaunch,
  launchedBlock,
  progressionQuizConfigFromBlock,
} from '@/features/practice/plan';
import { useTouchPiano } from './useTouchPiano';
import { KEY_NAMES, strings, t } from '@/content';
import {
  defaultProgressionQuizConfig,
  QUIZABLE_PROGRESSIONS,
  useProgressionQuiz,
  type PlayProgress,
  type ProgressionQuizApi,
  type ProgressionQuizConfig,
  type ProgressionQuizFeedback,
  type ProgressionQuizPrompt,
  type QuizAnswerMode,
  type QuizKeyMode,
} from '@/features';
import { midiToLabel, useMidiInput } from '@/io';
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
  CrossIcon,
  FlameIcon,
  KeyboardShortcutHint,
  LightbulbIcon,
  MusicPulseIcon,
  PianoKeyboard,
  PlayIcon,
  ProgressRing,
  Slider,
  StatTile,
  StopIcon,
  Tabs,
  TimerIcon,
  Toast,
  Toggle,
  VolumeIcon,
  type ShortcutItem,
} from '@/ui';
import { cn } from '@/ui/cn';
import { formatMusicalKey, hasModifierKey, isInteractiveTarget, toggleInList } from './pageUtils';

const COUNTS: readonly (number | undefined)[] = [5, 10, 20, undefined];
const CHOICE_COUNTS: readonly number[] = [2, 3, 4, 5, 6];
const BPM_MIN = 50;
const BPM_MAX = 140;
const BPM_STEP = 5;
const EMPTY_NOTES: readonly number[] = [];
const ALL_PROGRESSION_IDS: readonly string[] = QUIZABLE_PROGRESSIONS.map((p) => p.id);

const MINOR_PROGRESSION_IDS: ReadonlySet<string> = new Set(
  QUIZABLE_PROGRESSIONS.filter((p) => p.mode === 'minor').map((p) => p.id),
);

type KeyModeChoice = 'major' | 'minor' | 'both';
const KEY_MODE_TABS: readonly { value: KeyModeChoice; label: string }[] = [
  { value: 'major', label: strings.minor.majorKey },
  { value: 'minor', label: strings.minor.minorKey },
  { value: 'both', label: strings.minor.bothModes },
];
const KEY_MODE_VALUES: Record<KeyModeChoice, QuizKeyMode[]> = {
  major: ['major'],
  minor: ['minor'],
  both: ['major', 'minor'],
};

function keyModeChoice(modes: readonly QuizKeyMode[] | undefined): KeyModeChoice {
  const set = new Set(modes && modes.length > 0 ? modes : ['major']);
  if (set.has('major') && set.has('minor')) return 'both';
  return set.has('minor') ? 'minor' : 'major';
}

/** Thẻ nhỏ "thứ" cạnh tên vòng giọng thứ (pm-*). */
function MinorTag({ className }: { className?: string }) {
  return (
    <Badge variant="neutral" size="sm" className={className} data-testid="minor-tag">
      {strings.minor.minorTag}
    </Badge>
  );
}

const MODE_TABS: readonly { value: QuizAnswerMode; label: string }[] = [
  { value: 'choice', label: strings.quiz.answerModes.choice },
  { value: 'play', label: strings.quiz.answerModes.play },
];

/** 'Digit3' / 'Numpad3' → 2 (chỉ số đáp án 0-based, phím 1–9), ngược lại null. */
function optionFromKeyCode(code: string): number | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return match ? Number(match[1]) - 1 : null;
}

/** Phím tắt: 1–N = chọn đáp án, Space = phát lại, Enter = bắt đầu/tiếp, Esc = dừng. */
function useQuizShortcuts(api: ProgressionQuizApi, afterChoose: () => void) {
  const apiRef = useRef(api);
  const afterChooseRef = useRef(afterChoose);
  useEffect(() => {
    apiRef.current = api;
    afterChooseRef.current = afterChoose;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || hasModifierKey(e) || isInteractiveTarget(e.target)) return;
      const a = apiRef.current;
      const running = a.status === 'running';
      const option = optionFromKeyCode(e.code);
      if (option !== null && running && a.config.answerMode === 'choice') {
        e.preventDefault();
        a.choose(option);
        afterChooseRef.current();
      } else if (e.code === 'Space' && running) {
        e.preventDefault();
        a.replay();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (!running && a.invalidConfig) return;
        e.preventDefault();
        a.next();
      } else if (e.code === 'Escape' && running) {
        e.preventDefault();
        a.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function buildFeedbackSummary(
  feedback: ProgressionQuizFeedback,
  prompt: ProgressionQuizPrompt,
  mode: QuizAnswerMode,
): string {
  if (feedback.status === 'idle') {
    return mode === 'choice'
      ? t(strings.quiz.answerWithKeys, { n: prompt.options.length })
      : strings.quiz.hintText;
  }
  if (feedback.skipped) return strings.quiz.skipped;
  if (feedback.status === 'correct') {
    const ms =
      feedback.reactionMs === null
        ? ''
        : ` (${t(strings.common.milliseconds, { n: feedback.reactionMs })})`;
    return `${strings.feedback.correct}${ms}`;
  }
  const chosen = feedback.chosenIndex === null ? null : prompt.options[feedback.chosenIndex];
  if (chosen) {
    return `${strings.feedback.wrong} — ${t(strings.feedback.youAnswered, { answer: chosen.name })}`;
  }
  return strings.feedback.wrong;
}

function buildRevealText(prompt: ProgressionQuizPrompt): string {
  return t(strings.quiz.showInKey, {
    key: prompt.keyDisplay,
    chords: prompt.chordsDisplay.join(' – '),
  });
}

interface SelectChipProps {
  selected: boolean;
  onClick: () => void;
  children: string;
  disabled?: boolean;
}

function SelectChip({ selected, onClick, children, disabled = false }: SelectChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 py-2 text-ui-sm font-medium cursor-pointer select-none',
        'transition-colors duration-fast disabled:cursor-not-allowed disabled:opacity-40',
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

type SlotState = 'idle' | 'playing' | 'done' | 'current' | 'wrong' | 'revealed';

interface ChordSlotsProps {
  prompt: ProgressionQuizPrompt;
  playingIndex: number | null;
  playProgress: PlayProgress | null;
  answered: boolean;
  /** Nhãn danh sách theo chế độ trả lời (chọn đáp án không "đàn lại"). */
  mode: QuizAnswerMode;
}

/**
 * Hàng ô hợp âm (thường 4): ô đang phát sáng màu "đang bấm"; chế độ đàn lại có thêm
 * trạng thái xong / đang chờ / sai. Tên hợp âm chỉ lộ khi đã đàn đúng ô đó hoặc đã trả lời.
 */
const ChordSlots = memo(function ChordSlots({
  prompt,
  playingIndex,
  playProgress,
  answered,
  mode,
}: ChordSlotsProps) {
  const total = prompt.chords.length;
  return (
    <ol
      aria-label={mode === 'play' ? strings.quiz.playBack : strings.quiz.question}
      className="grid w-full max-w-2xl gap-2 sm:gap-3"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    >
      {prompt.chords.map((_, i) => {
        const isPlaying = playingIndex === i;
        let state: SlotState = 'idle';
        if (playProgress) {
          const last = playProgress.lastTry;
          if (i < playProgress.current) state = 'done';
          else if (answered) state = 'revealed';
          else if (i === playProgress.current) {
            state = last && !last.ok && last.index === i ? 'wrong' : 'current';
          }
        } else if (answered) {
          state = 'revealed';
        }
        const showName = state === 'done' || state === 'revealed';
        const position = t(strings.common.of, { current: i + 1, total });

        return (
          <li
            key={`${prompt.id}-${i}`}
            aria-current={isPlaying || state === 'current' ? 'step' : undefined}
            data-slot-state={isPlaying ? 'playing' : state}
            className={cn(
              'relative flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-center',
              'transition-colors duration-instant sm:min-h-[92px]',
              isPlaying
                ? 'border-active bg-active-soft text-active-text shadow-sm'
                : state === 'done'
                  ? 'border-correct-border bg-correct-soft text-correct-text'
                  : state === 'wrong'
                    ? 'border-wrong-border bg-wrong-soft text-wrong-text'
                    : state === 'current'
                      ? 'border-primary-border bg-primary-soft text-primary-text'
                      : state === 'revealed'
                        ? 'border-border-strong bg-surface-elevated text-fg'
                        : 'border-border bg-surface-muted text-fg-muted',
            )}
          >
            <span className="absolute left-2 top-1.5 font-mono text-[11px] font-semibold leading-none opacity-80">
              {position}
            </span>
            {state === 'done' && (
              <CheckIcon size={14} className="absolute right-2 top-1.5" aria-hidden="true" />
            )}
            {state === 'wrong' && (
              <CrossIcon size={14} className="absolute right-2 top-1.5" aria-hidden="true" />
            )}
            {isPlaying && (
              <MusicPulseIcon size={16} className="absolute right-2 top-1.5" aria-hidden="true" />
            )}
            {showName ? (
              <>
                <span className="mt-2 max-w-full font-display text-[clamp(0.95rem,4vw,1.875rem)] font-extrabold leading-none tracking-tight">
                  {prompt.chordsDisplay[i]}
                </span>
                <span className="font-mono text-ui-xs font-semibold opacity-85">
                  {prompt.degrees[i]}
                </span>
              </>
            ) : (
              <span
                aria-hidden="true"
                className={cn(
                  'mt-2 block h-2.5 w-2.5 rounded-full',
                  isPlaying ? 'bg-active' : state === 'wrong' ? 'bg-wrong' : 'bg-border-strong',
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
});

interface OptionCardsProps {
  prompt: ProgressionQuizPrompt;
  feedback: ProgressionQuizFeedback;
  answered: boolean;
  onChoose: (index: number) => void;
}

const OptionCards = memo(function OptionCards({
  prompt,
  feedback,
  answered,
  onChoose,
}: OptionCardsProps) {
  return (
    <div
      role="group"
      aria-label={strings.quiz.answerModes.choice}
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3"
    >
      {prompt.options.map((option, i) => {
        const isCorrect = answered && i === prompt.correctIndex;
        const isWrongChosen = answered && feedback.chosenIndex === i && i !== prompt.correctIndex;
        const dimmed = answered && !isCorrect && !isWrongChosen;
        return (
          <button
            key={option.id}
            type="button"
            disabled={answered}
            aria-pressed={feedback.chosenIndex === i}
            onClick={() => onChoose(i)}
            className={cn(
              'group flex min-h-[84px] items-center gap-4 rounded-xl border px-4 py-3 text-left cursor-pointer select-none',
              'transition-colors duration-instant',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
              'sm:min-h-[96px] sm:px-5',
              isCorrect
                ? 'border-correct-border bg-correct-soft text-correct-text shadow-sm'
                : isWrongChosen
                  ? 'border-wrong-border bg-wrong-soft text-wrong-text shadow-sm'
                  : 'border-border-strong bg-surface text-fg hover:border-primary-border hover:bg-primary-soft/60',
              dimmed && 'opacity-55',
              answered && 'cursor-default',
            )}
          >
            <kbd
              aria-hidden="true"
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border font-mono text-lg font-bold',
                isCorrect
                  ? 'border-correct bg-correct text-correct-fg'
                  : isWrongChosen
                    ? 'border-wrong bg-wrong text-wrong-fg'
                    : 'border-border bg-surface-elevated text-fg-muted group-hover:text-primary-text',
              )}
            >
              {i + 1}
            </kbd>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xl font-bold leading-tight">{option.name}</span>
                {MINOR_PROGRESSION_IDS.has(option.id) && <MinorTag />}
              </span>
              <span
                className={cn(
                  'font-mono text-ui-sm font-semibold tabular-nums',
                  isCorrect || isWrongChosen ? 'opacity-90' : 'text-fg-muted',
                )}
              >
                {option.label}
              </span>
            </span>
            {isCorrect && (
              <span className="flex shrink-0 items-center gap-1.5 text-ui-sm font-semibold">
                <CheckIcon size={20} />
                {strings.status.correct}
              </span>
            )}
            {isWrongChosen && (
              <span className="flex shrink-0 items-center gap-1.5 text-ui-sm font-semibold">
                <CrossIcon size={20} />
                {strings.status.wrong}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

/**
 * Bàn phím piano của chế độ "Đàn lại trên MIDI". Tách riêng (memo) để chỉ component này
 * re-render theo từng sự kiện MIDI; điểm chấm do controller xử lý.
 */
const LiveQuizKeyboard = memo(function LiveQuizKeyboard({
  playProgress,
  answered,
}: {
  playProgress: PlayProgress;
  answered: boolean;
}) {
  const midi = useMidiInput();
  const keyCount = useSettings((s) => s.keyCount);
  const showNoteNames = useSettings((s) => s.showNoteNames);
  const touchSource = useSettings((s) => s.inputSource === 'touch');
  const touch = useTouchPiano(touchSource && !answered);
  const range = touchSource ? { low: 48, high: 79 } : KEY_RANGES[keyCount];
  const last = playProgress.lastTry;

  const heldText = useMemo(
    () => (midi.heldNotes.length > 0 ? midi.heldNotes.map(midiToLabel).join(' · ') : '—'),
    [midi.heldNotes],
  );

  const lastTryText = last
    ? last.ok
      ? `${strings.feedback.correct} ${last.expectedDisplay}`
      : `${t(strings.quiz.wrongChord, { n: last.index + 1 })}${
          answered ? ` — ${t(strings.feedback.answerWas, { answer: last.expectedDisplay })}` : ''
        }`
    : null;

  return (
    <section aria-label={strings.piano.ariaLabel} className="flex flex-col gap-2.5">
      <div
        data-testid="quiz-last-try"
        className={cn(
          'flex min-h-11 items-center gap-2.5 rounded-lg border px-4 py-2 text-ui-sm font-medium transition-colors duration-instant',
          !last
            ? 'border-border bg-surface-muted text-fg-muted'
            : last.ok
              ? 'border-correct-border bg-correct-soft text-correct-text'
              : 'border-wrong-border bg-wrong-soft text-wrong-text',
        )}
      >
        {last && (last.ok ? <CheckIcon size={18} /> : <CrossIcon size={18} />)}
        <span className="font-semibold">
          {t(strings.quiz.playBackProgress, {
            current: Math.min(playProgress.current + 1, playProgress.total),
            total: playProgress.total,
          })}
        </span>
        {lastTryText && <span>· {lastTryText}</span>}
      </div>
      <PianoKeyboard
        range={range}
        activeNotes={midi.heldNotes}
        correctNotes={last?.ok ? last.played : EMPTY_NOTES}
        wrongNotes={last && !last.ok ? last.played : EMPTY_NOTES}
        showNoteNames={showNoteNames}
        {...touch}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-ui-xs text-fg-muted">
        <span className="font-mono tabular-nums">
          {t(strings.device.notesHeld, { notes: heldText })}
        </span>
        {midi.inputs.length === 0 && <span>{strings.home.deviceWarning}</span>}
      </div>
    </section>
  );
});

export function ProgressionQuizPage() {
  const [params] = useSearchParams();
  const checkpoint = checkpointLaunch(params, 'quiz');
  const [config, setConfig] = useState<ProgressionQuizConfig>(() => {
    const defaults = defaultProgressionQuizConfig(
      checkpoint ? [] : useSettings.getState().preferredKeys,
    );
    const block = launchedBlock(params, 'progressionQuiz')?.config;
    return block ? progressionQuizConfigFromBlock(block, defaults) : defaults;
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
  const practiceRegionRef = useRef<HTMLElement | null>(null);
  const focusPractice = () => practiceRegionRef.current?.focus({ preventScroll: true });

  const quiz = useProgressionQuiz(exerciseConfig);
  useQuizShortcuts(quiz, focusPractice);

  const running = quiz.status === 'running';
  const { prompt, feedback, score } = quiz;
  const answered = quiz.phase === 'answered';
  const accuracyPct = Math.round(score.accuracy * 100);
  const mode = quiz.config.answerMode;
  const stageReady = running && prompt !== null;
  const wasStageReadyRef = useRef(false);

  useEffect(() => {
    if (stageReady && !wasStageReadyRef.current) {
      practiceRegionRef.current?.focus({ preventScroll: true });
    }
    wasStageReadyRef.current = stageReady;
  }, [stageReady]);

  const selectedProgressionIds =
    config.progressionIds.length === 0 ? ALL_PROGRESSION_IDS : config.progressionIds;
  const allProgressionsSelected = selectedProgressionIds.length === ALL_PROGRESSION_IDS.length;
  const allKeysSelected = config.keys.length === KEY_NAMES.length;
  const modeChoice = keyModeChoice(config.modes);
  const visibleModes = KEY_MODE_VALUES[modeChoice];
  const visibleProgressions = QUIZABLE_PROGRESSIONS.filter((p) =>
    visibleModes.includes(p.mode ?? 'major'),
  );
  const maxChoices = Math.max(2, selectedProgressionIds.length);

  const optionCount = prompt?.options.length ?? config.choicesCount;
  const shortcuts = useMemo(() => {
    if (!running) {
      return [{ keys: strings.shortcuts.keys.enter, label: strings.common.start }];
    }
    const items: ShortcutItem[] = [
      { keys: strings.shortcuts.keys.space, label: strings.shortcuts.replay },
    ];
    if (mode === 'choice') {
      items.push({
        keys: t(strings.shortcuts.keys.digitsN, { n: optionCount }),
        label: strings.shortcuts.chooseOption,
      });
    }
    items.push(
      { keys: strings.shortcuts.keys.enter, label: strings.shortcuts.next },
      { keys: strings.shortcuts.keys.esc, label: strings.shortcuts.stop },
    );
    return items;
  }, [running, mode, optionCount]);

  const handleChoose = (index: number) => {
    quiz.choose(index);
    focusPractice();
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header gọn */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-heading font-bold tracking-tight text-fg">
              {strings.quiz.title}
            </h1>
            <Badge variant="neutral" size="md">
              {strings.quiz.answerModes[mode]}
            </Badge>
            {running && quiz.progress.total !== null && (
              <Badge variant="primary" size="md">
                {t(strings.common.question, {
                  current: Math.min(
                    quiz.progress.current + (answered ? 0 : 1),
                    quiz.progress.total,
                  ),
                  total: quiz.progress.total,
                })}
              </Badge>
            )}
          </div>
          {!running && <p className="mt-1 text-ui-sm text-fg-muted">{strings.quiz.subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!running ? (
            <Button
              variant="primary"
              size="lg"
              leftIcon={<PlayIcon size={18} />}
              shortcut={strings.shortcuts.keys.enter}
              disabled={quiz.invalidConfig}
              onClick={quiz.start}
            >
              {quiz.status === 'finished' ? strings.common.tryAgainSession : strings.common.start}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="md"
              leftIcon={<StopIcon size={17} />}
              shortcut={strings.shortcuts.keys.esc}
              onClick={quiz.stop}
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
          value={quiz.streak}
          tone={quiz.streak >= 5 ? 'hint' : 'neutral'}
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

      {/* Sân khấu đố vòng khi đang chạy */}
      {running && prompt && (
        <section
          ref={practiceRegionRef}
          tabIndex={-1}
          aria-label={strings.quiz.title}
          className="flex flex-col gap-5 focus:outline-none"
        >
          <div
            className={cn(
              'relative flex flex-col items-center justify-center gap-4 rounded-xl border px-4 py-6 text-center shadow-sm transition-colors duration-fast sm:px-10 sm:py-8',
              feedback.status === 'correct'
                ? 'border-correct-border bg-correct-soft'
                : feedback.status === 'wrong'
                  ? 'border-wrong-border bg-wrong-soft'
                  : quiz.playing
                    ? 'border-active-border bg-active-soft'
                    : 'border-border bg-surface',
            )}
          >
            {/* Dòng trạng thái cố định chiều cao */}
            <div className="flex min-h-8 flex-wrap items-center justify-center gap-2">
              {quiz.playing ? (
                <Badge
                  variant="active"
                  size="md"
                  icon={<MusicPulseIcon size={16} />}
                  data-testid="quiz-status"
                >
                  {strings.quiz.playing}
                  {quiz.playingIndex !== null &&
                    ` ${t(strings.common.of, {
                      current: quiz.playingIndex + 1,
                      total: prompt.chords.length,
                    })}`}
                </Badge>
              ) : feedback.status === 'correct' ? (
                <Badge variant="correct" size="md" withStatusIcon>
                  {strings.status.correct}
                </Badge>
              ) : feedback.status === 'wrong' ? (
                <Badge variant="wrong" size="md" withStatusIcon>
                  {feedback.skipped ? strings.quiz.skipped : strings.status.wrong}
                </Badge>
              ) : (
                <Badge variant="primary" size="md">
                  {strings.quiz.answerModes[mode]}
                </Badge>
              )}
              <Badge variant="neutral" size="md">
                {t(strings.common.keyOf, { key: prompt.keyDisplay })}
              </Badge>
              {prompt.mode === 'minor' && <MinorTag />}
              {prompt.keyChanged && !answered && (
                <Badge variant="hint" size="sm" withStatusIcon>
                  {t(strings.ear.keyChanged, { key: prompt.keyDisplay })}
                </Badge>
              )}
            </div>

            <h2 className="font-display text-[clamp(2rem,4.5vw,3.5rem)] font-extrabold leading-tight tracking-tight text-fg">
              {mode === 'play' ? strings.quiz.playBack : strings.quiz.question}
            </h2>

            <ChordSlots
              prompt={prompt}
              playingIndex={quiz.playingIndex}
              playProgress={mode === 'play' ? quiz.playProgress : null}
              answered={answered}
              mode={mode}
            />

            {answered && (
              <p data-testid="quiz-reveal" className="text-subtitle font-semibold text-fg">
                {buildRevealText(prompt)}
              </p>
            )}
            {answered && prompt.mode === 'minor' && (
              <p
                data-testid="quiz-reveal-roman"
                className="flex flex-wrap items-center justify-center gap-2 font-mono text-ui-sm font-semibold text-fg-muted"
              >
                <MinorTag />
                <span>{prompt.degrees.join('–')}</span>
              </p>
            )}
          </div>

          {mode === 'choice' ? (
            <OptionCards
              prompt={prompt}
              feedback={feedback}
              answered={answered}
              onChoose={handleChoose}
            />
          ) : (
            quiz.playProgress && (
              <LiveQuizKeyboard playProgress={quiz.playProgress} answered={answered} />
            )
          )}

          {/* Phản hồi đúng/sai */}
          <div
            data-testid="quiz-feedback"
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
            <span>{buildFeedbackSummary(feedback, prompt, mode)}</span>
          </div>

          {/* Nút điều khiển */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="md"
              leftIcon={<VolumeIcon size={17} />}
              shortcut={strings.shortcuts.keys.space}
              onClick={quiz.replay}
            >
              {strings.quiz.playAgain}
            </Button>
            <Button
              variant="outline"
              size="md"
              leftIcon={<MusicPulseIcon size={17} />}
              onClick={quiz.playBassOnly}
            >
              {strings.quiz.playBassOnly}
            </Button>
            {!answered && (
              <Button
                variant="ghost"
                size="md"
                leftIcon={<LightbulbIcon size={17} />}
                onClick={quiz.reveal}
              >
                {strings.quiz.giveUp}
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              rightIcon={<ArrowRightIcon size={17} />}
              shortcut={strings.shortcuts.keys.enter}
              onClick={quiz.next}
            >
              {strings.common.next}
            </Button>
          </div>
        </section>
      )}

      {/* Tổng kết phiên tập */}
      {quiz.status === 'finished' && (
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
          </div>

          {quiz.history.length > 0 && (
            <div className="border-t border-border pt-4">
              <h3 className="mb-2.5 text-ui-xs font-mono uppercase tracking-wider text-fg-muted">
                {strings.common.recentHistory}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {quiz.history.map((item, idx) => (
                  <li key={`${item.promptId}-${idx}`}>
                    <Badge variant={item.ok ? 'correct' : 'wrong'} size="sm" withStatusIcon>
                      {item.keyDisplay} · {item.label}
                      {item.chosenLabel !== null && !item.ok ? ` (${item.chosenLabel})` : ''}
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
              <CardDescription>{strings.quiz.subtitle}</CardDescription>
            </div>
          </CardHeader>

          {quiz.invalidConfig && (
            <Toast
              variant="wrong"
              title={config.keys.length === 0 ? strings.quiz.noKeys : strings.quiz.chooseAtLeastTwo}
            />
          )}

          {/* Cách trả lời */}
          <div className="flex flex-col gap-3">
            <span className="text-base font-semibold text-fg">{strings.quiz.answerModeLabel}</span>
            <Tabs
              items={MODE_TABS}
              value={config.answerMode}
              onChange={(answerMode) => setConfig((prev) => ({ ...prev, answerMode }))}
              ariaLabel={strings.quiz.answerModeLabel}
              fullWidth
            />
          </div>

          {/* Giọng của vòng (T-125) */}
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <span className="text-base font-semibold text-fg">{strings.minor.modesLabel}</span>
            <Tabs
              items={KEY_MODE_TABS}
              value={modeChoice}
              onChange={(choice) =>
                setConfig((prev) => ({ ...prev, modes: [...KEY_MODE_VALUES[choice]] }))
              }
              ariaLabel={strings.minor.modesLabel}
              fullWidth
            />
          </div>

          {/* Vòng được hỏi */}
          <div className="border-t border-border pt-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.quiz.progressionsLabel}
              </legend>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={allProgressionsSelected ? 'secondary' : 'outline'}
                  size="sm"
                  aria-pressed={allProgressionsSelected}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      progressionIds: allProgressionsSelected
                        ? ALL_PROGRESSION_IDS.slice(0, 1)
                        : [...ALL_PROGRESSION_IDS],
                    }))
                  }
                >
                  {strings.common.all}
                </Button>
                {visibleProgressions.map((p) => (
                  <SelectChip
                    key={p.id}
                    selected={selectedProgressionIds.includes(p.id)}
                    onClick={() =>
                      setConfig((prev) => {
                        const current =
                          prev.progressionIds.length === 0
                            ? ALL_PROGRESSION_IDS
                            : prev.progressionIds;
                        const nextIds = toggleInList(current, p.id);
                        // Rỗng = "tất cả" theo contract → giữ ít nhất 1 vòng để chip khớp thực tế.
                        return nextIds.length === 0 ? prev : { ...prev, progressionIds: nextIds };
                      })
                    }
                  >
                    {p.mode === 'minor' ? `${p.name} · ${strings.minor.minorTag}` : p.name}
                  </SelectChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Các tone được hỏi */}
          <div className="border-t border-border pt-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-base font-semibold text-fg">
                {strings.quiz.keysPool}
              </legend>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={allKeysSelected ? 'secondary' : 'outline'}
                  size="sm"
                  aria-pressed={allKeysSelected}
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

          {/* Tốc độ, số đáp án, bass */}
          <div className="grid grid-cols-1 gap-5 border-t border-border pt-5 sm:grid-cols-2">
            <Slider
              label={strings.quiz.tempo}
              value={config.bpm}
              min={BPM_MIN}
              max={BPM_MAX}
              step={BPM_STEP}
              valueLabel={t(strings.common.bpm, { n: config.bpm })}
              onChange={(bpm) => setConfig((prev) => ({ ...prev, bpm }))}
            />
            <fieldset
              disabled={config.answerMode !== 'choice'}
              className="flex flex-col gap-2.5 disabled:opacity-60"
            >
              <legend className="mb-2.5 text-base font-semibold text-fg">
                {strings.quiz.choicesCount}
              </legend>
              <div className="flex flex-wrap gap-2">
                {CHOICE_COUNTS.map((n) => (
                  <SelectChip
                    key={n}
                    selected={config.choicesCount === n}
                    disabled={n > maxChoices || config.answerMode !== 'choice'}
                    onClick={() => setConfig((prev) => ({ ...prev, choicesCount: n }))}
                  >
                    {String(n)}
                  </SelectChip>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Số câu & bass */}
          <div className="grid grid-cols-1 gap-5 border-t border-border pt-5 sm:grid-cols-2 sm:items-center">
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-base font-semibold text-fg">
                {strings.quiz.questionCount}
              </legend>
              <div className="flex flex-wrap gap-2">
                {COUNTS.map((n) => (
                  <SelectChip
                    key={n ?? 'endless'}
                    selected={config.count === n}
                    onClick={() => setConfig((prev) => ({ ...prev, count: n }))}
                  >
                    {n === undefined ? strings.quiz.endless : String(n)}
                  </SelectChip>
                ))}
              </div>
            </fieldset>

            <Toggle
              checked={config.playBass}
              onChange={(playBass) => setConfig((prev) => ({ ...prev, playBass }))}
              label={strings.quiz.playBassToggle}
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

      {quiz.storageError && <Toast variant="wrong" title={strings.errors.storageFailed} />}

      {/* Phím tắt */}
      <div className="flex justify-end">
        <KeyboardShortcutHint items={shortcuts} compact />
      </div>
    </div>
  );
}
