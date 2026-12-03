import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Bậc hợp âm (degree string)                                          */
/* ------------------------------------------------------------------ */

/**
 * Hậu tố loại hợp âm mà engine hiểu (khớp `parseDegree` trong src/engine/degrees.ts).
 *
 * Quy ước của engine:
 * - Không hậu tố = hợp âm 3 nốt DIATONIC của giọng: ở C, "1" → C, "2" → Dm, "3" → Em,
 *   "6" → Am, "7" → Bdim. Bậc có dấu hóa (b/#) không hậu tố = trưởng ("b7" → Bb).
 * - "M" = ép thành hợp âm TRƯỞNG trên bậc vốn thứ/giảm: "3M" → E, "2M" → D, "6M" → A ở C.
 *   `toDegree()` của engine sinh ra dạng "3M" nên dữ liệu phải chấp nhận nó.
 * - "m" vẫn được viết tường minh ("6m", "3m") cho dễ đọc, dù trùng với mặc định diatonic.
 */
export const DEGREE_QUALITY_SUFFIXES = [
  'm',
  'M',
  '7',
  'maj7',
  'm7',
  'sus4',
  'add9',
  'dim',
] as const;

/**
 * Định dạng: [b|#]bậc(1–7)[hậu tố][/[b|#]bậc bass]
 * Ví dụ: "1", "6m", "3M", "5/7", "6m/5", "2m7", "57", "1maj7", "b7", "4m".
 * Thứ tự alternation: maj7 / m7 phải đứng trước m / 7.
 */
export const DEGREE_REGEX = /^(b|#)?[1-7](maj7|m7|sus4|add9|dim|m|M|7)?(\/(b|#)?[1-7])?$/;

export const DegreeStringSchema = z.string().regex(DEGREE_REGEX, 'Chuỗi bậc không hợp lệ');
export type DegreeString = z.infer<typeof DegreeStringSchema>;

/** Giọng: trưởng hay thứ. */
export const KEY_MODES = ['major', 'minor'] as const;
export const KeyModeSchema = z.enum(KEY_MODES);
export type KeyMode = z.infer<typeof KeyModeSchema>;

/** Gam thứ dùng để tính bậc ở giọng thứ: tự nhiên (bậc 7 = G ở Am) hay hòa âm (♯7 = G♯). */
export const MINOR_SCALES = ['natural', 'harmonic'] as const;
export const MinorScaleSchema = z.enum(MINOR_SCALES);
export type MinorScale = z.infer<typeof MinorScaleSchema>;

const ROMAN_NUMERAL = '(?:VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)';
const ROMAN_ACC = '[b#♭♯]?';

/**
 * Token La Mã giọng thứ (khớp `parseMinorRoman` trong src/engine/degrees.ts):
 * [♭|♯]numeral[hậu tố][/[♭|♯]bậc bass | /numeral đích].
 * Hoa = trưởng (III, VI, VII, V, V7, I7, IV), thường = thứ (i, iv, v); ii°, ♯vii°7.
 * Bass `/số` tính theo bậc của giọng thứ tự nhiên: i/♯7 = Am/G♯, i/7 = Am/G, IV/♯6 = D/F♯.
 * Ví dụ: "i", "VI", "V7", "ii°", "♯vii°7", "i/♯7", "IV/♯6", "V7/iv", "I7".
 */
export const MINOR_ROMAN_REGEX = new RegExp(
  `^${ROMAN_ACC}${ROMAN_NUMERAL}(?:maj7|sus4|add9|°7|ø7|°|7)?(?:/(?:${ROMAN_ACC}[1-7]|${ROMAN_ACC}${ROMAN_NUMERAL}))?$`,
  'u',
);

export const MinorRomanSchema = z
  .string()
  .regex(MINOR_ROMAN_REGEX, 'Token La Mã giọng thứ không hợp lệ');

/* ------------------------------------------------------------------ */
/* Vòng hòa âm                                                          */
/* ------------------------------------------------------------------ */

export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type Difficulty = z.infer<typeof DifficultySchema>;

const IdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id phải là kebab-case');

const chordCount = (text: string): number => text.trim().split(/\s+/).length;

export const ProgressionSchema = z
  .object({
    id: IdSchema,
    /** Tên tiếng Việt hiển thị, ví dụ "Vòng 1–5–6–4". */
    name: z.string().min(1),
    /** Ký hiệu bậc ngắn gọn để hiển thị, ví dụ "1–5–6–4" hoặc "i–VI–III–VII". */
    label: z.string().min(1),
    /**
     * Giọng của vòng; bỏ trống = 'major'.
     * - major: `degrees` là chuỗi bậc số (DEGREE_REGEX) → engine `progressionInKey`.
     * - minor: `degrees` là token La Mã giọng thứ (MINOR_ROMAN_REGEX) → engine
     *   `minorProgressionInKey(degrees, '<tonic> minor')`.
     */
    mode: KeyModeSchema.optional(),
    degrees: z.array(z.string().min(1)).min(2),
    /** Giọng trưởng (bắt buộc): tên hợp âm ở tone C, cách nhau bằng dấu cách; khớp số `degrees`. */
    exampleInC: z.string().min(1).optional(),
    /** Giọng thứ (bắt buộc): tên hợp âm ở La thứ (Am), cách nhau bằng dấu cách. */
    exampleInAm: z.string().min(1).optional(),
    description: z.string().min(1),
    /** Dùng được cho F3 (Đố vòng hòa âm): vòng ngắn ~3–4 hợp âm, dễ phân biệt. */
    quizable: z.boolean(),
    difficulty: DifficultySchema,
    tags: z.array(z.string().min(1)),
  })
  .superRefine((p, ctx) => {
    const minor = p.mode === 'minor';
    const re = minor ? MINOR_ROMAN_REGEX : DEGREE_REGEX;
    p.degrees.forEach((d, i) => {
      if (!re.test(d)) {
        ctx.addIssue({
          code: 'custom',
          message: minor ? 'Token La Mã giọng thứ không hợp lệ' : 'Chuỗi bậc không hợp lệ',
          path: ['degrees', i],
        });
      }
    });
    const field = minor ? 'exampleInAm' : 'exampleInC';
    const example = minor ? p.exampleInAm : p.exampleInC;
    if (example === undefined) {
      ctx.addIssue({ code: 'custom', message: `thiếu ${field}`, path: [field] });
    } else if (chordCount(example) !== p.degrees.length) {
      ctx.addIssue({
        code: 'custom',
        message: `${field} phải có đúng số hợp âm bằng degrees`,
        path: [field],
      });
    }
  });
export type Progression = z.infer<typeof ProgressionSchema>;

/** Giọng của vòng (mặc định trưởng). */
export const progressionMode = (p: Pick<Progression, 'mode'>): KeyMode => p.mode ?? 'major';

/** Ví dụ hiển thị: tone C (trưởng) hoặc Am (thứ) + danh sách hợp âm. */
export function progressionExample(p: Pick<Progression, 'mode' | 'exampleInC' | 'exampleInAm'>): {
  key: 'C' | 'Am';
  chords: string[];
} {
  const minor = progressionMode(p) === 'minor';
  const text = (minor ? p.exampleInAm : p.exampleInC) ?? '';
  return { key: minor ? 'Am' : 'C', chords: text.trim().split(/\s+/).filter(Boolean) };
}

/* ------------------------------------------------------------------ */
/* Lộ trình 9 tuần                                                      */
/* ------------------------------------------------------------------ */

/** 12 tone dùng cho Chord Drill (cách viết engine/tonal hiểu). */
export const KEY_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const KeyNameSchema = z.enum(KEY_NAMES);
export type KeyName = z.infer<typeof KeyNameSchema>;

/** Loại hợp âm của F1 Chord Drill. */
export const CHORD_QUALITIES = ['major', 'minor', '7', 'maj7', 'm7', 'sus4', 'add9'] as const;
export const ChordQualitySchema = z.enum(CHORD_QUALITIES);
export type ChordQuality = z.infer<typeof ChordQualitySchema>;

export const ACTIVITIES = [
  'chordDrill',
  'earDegree',
  'progressionQuiz',
  'songs',
  'rhythm',
  'melodyEcho',
  'checkpoint',
  'free',
] as const;
export const ActivitySchema = z.enum(ACTIVITIES);
export type Activity = z.infer<typeof ActivitySchema>;

const DegreeNumberSchema = z.number().int().min(1).max(7);

export const ChordDrillConfigSchema = z.object({
  keys: z.array(KeyNameSchema).min(1),
  qualities: z.array(ChordQualitySchema).min(1),
  /** 0 = thế gốc, 1 = đảo 1, 2 = đảo 2, 3 = đảo 3 (chỉ hợp âm 4 nốt). */
  inversions: z.array(z.number().int().min(0).max(3)).min(1),
  /** Mục tiêu thời gian phản xạ (ms) để coi là "nhanh". */
  targetMs: z.number().int().positive().optional(),
  /**
   * Gốc riêng cho hợp âm thứ (vd thứ song song của `keys`: C → A, G → E…). Bỏ trống = dùng
   * `keys` cho mọi loại hợp âm. Hợp âm trưởng/7/maj7… vẫn lấy gốc từ `keys`.
   */
  minorRoots: z.array(KeyNameSchema).min(1).optional(),
  /**
   * Chế độ "Nối hợp âm": đàn chuỗi `length` hợp âm liên tiếp, chấm voice-leading (giữ nốt
   * chung, di chuyển ít). `progressions` = id vòng lấy chuỗi từ đó (bỏ trống = app tự chọn).
   * Vòng giọng thứ dùng tonic trong `keys` làm chủ âm giọng thứ.
   */
  sequence: z
    .object({
      length: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      progressions: z.array(IdSchema).min(1).optional(),
    })
    .optional(),
  /** Bật nhận xét chất lượng tiếng đàn (cân bằng tay, hợp âm trầm đục, pedal) — chỉ đàn MIDI. */
  touchQuality: z.boolean().optional(),
});
export type ChordDrillConfig = z.infer<typeof ChordDrillConfigSchema>;

export const EarDegreeConfigSchema = z
  .object({
    /** note = 1 nốt giai điệu, bass = nốt bass, chord = hợp âm theo bậc. */
    mode: z.enum(['note', 'bass', 'chord']),
    /**
     * Giọng được hỏi; bỏ trống = 'major'. (Tên `keyMode` vì `mode` đã là kiểu câu hỏi.)
     * Khi 'minor': `keys` là chủ âm giọng thứ (A = La thứ) và bậc tính từ chủ âm thứ.
     */
    keyMode: KeyModeSchema.optional(),
    /** Chỉ dùng khi keyMode 'minor'; bỏ trống = 'natural'. 'harmonic' = bậc 7 là nốt dẫn ♯7. */
    minorScale: MinorScaleSchema.optional(),
    degrees: z.array(DegreeNumberSchema).min(2),
    randomKey: z.boolean(),
    /** Tone được hỏi khi randomKey; bỏ trống = mọi tone. */
    keys: z.array(KeyNameSchema).min(1).optional(),
  })
  .refine((c) => c.minorScale === undefined || c.keyMode === 'minor', {
    message: "minorScale chỉ dùng với keyMode 'minor'",
    path: ['minorScale'],
  });
export type EarDegreeConfig = z.infer<typeof EarDegreeConfigSchema>;

export const ProgressionQuizConfigSchema = z.object({
  progressionIds: z.array(IdSchema).min(2),
  /** choice = chọn đáp án, play = đàn lại trên MIDI. */
  answerMode: z.enum(['choice', 'play']),
  randomKey: z.boolean(),
  /** Tone được hỏi khi randomKey; bỏ trống = mọi tone. Vòng giọng thứ: tonic = chủ âm thứ. */
  keys: z.array(KeyNameSchema).min(1).optional(),
  /** Giọng của các vòng được hỏi; bỏ trống = ['major'] (chỉ vòng trưởng). */
  modes: z.array(KeyModeSchema).min(1).optional(),
});
export type ProgressionQuizConfig = z.infer<typeof ProgressionQuizConfigSchema>;

export const SongsConfigSchema = z.object({
  /** Rỗng = bài của người dùng (tự thêm). */
  songIds: z.array(IdSchema),
  transpose: z.boolean(),
  showDegrees: z.boolean(),
});
export type SongsConfig = z.infer<typeof SongsConfigSchema>;

export const RhythmConfigSchema = z.object({
  patternId: IdSchema,
  bpm: z.number().int().min(30).max(200),
  withMetronome: z.boolean(),
});
export type RhythmConfig = z.infer<typeof RhythmConfigSchema>;

/**
 * Cấp độ "Đàn lại giai điệu" (khớp music-engine MELODY_LEVELS, cùng thứ tự):
 * m1 dễ nhất → m8 tự do; m6h (thứ hòa âm) đứng cuối như engine.
 */
export const MELODY_LEVEL_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm6h'] as const;
export const MelodyLevelIdSchema = z.enum(MELODY_LEVEL_IDS);
export type MelodyLevelId = z.infer<typeof MelodyLevelIdSchema>;

/** Cấp tiết tấu giai điệu (khớp music-engine RHYTHM_LEVELS). */
export const RHYTHM_LEVEL_IDS = ['r1', 'r2', 'r3', 'r4', 'r5'] as const;
export const RhythmLevelIdSchema = z.enum(RHYTHM_LEVEL_IDS);
export type RhythmLevelId = z.infer<typeof RhythmLevelIdSchema>;

export const MelodyEchoConfigSchema = z.object({
  levels: z.array(MelodyLevelIdSchema).min(1),
  /** Cấp tiết tấu được hỏi; bỏ trống / rỗng = chỉ chấm cao độ. */
  rhythm: z.array(RhythmLevelIdSchema).optional(),
  randomKey: z.boolean(),
  /** Tone được hỏi khi randomKey; bỏ trống = mọi tone. */
  keys: z.array(KeyNameSchema).min(1).optional(),
});
export type MelodyEchoConfig = z.infer<typeof MelodyEchoConfigSchema>;

/** Số câu mỗi phần của bài kiểm tra cuối tuần. */
export const CheckpointConfigSchema = z.object({
  ear: z.number().int().min(0).max(100),
  quiz: z.number().int().min(0).max(100),
  melody: z.number().int().min(0).max(100),
  drill: z.number().int().min(0).max(100),
});
export type CheckpointConfig = z.infer<typeof CheckpointConfigSchema>;

/** Mặc định khi khối checkpoint không có config: 20 câu bậc, 10 vòng, 10 giai điệu, 20 hợp âm. */
export const DEFAULT_CHECKPOINT_CONFIG: CheckpointConfig = {
  ear: 20,
  quiz: 10,
  melody: 10,
  drill: 20,
};

export const FreeConfigSchema = z.object({
  focus: z.string().min(1),
});
export type FreeConfig = z.infer<typeof FreeConfigSchema>;

const blockBase = {
  minutes: z.number().int().min(1).max(60),
  /** Hướng dẫn ngắn hiển thị ở "Hôm nay tập gì". */
  note: z.string().min(1).optional(),
};

export const PracticeBlockSchema = z.discriminatedUnion('activity', [
  z.object({
    activity: z.literal('chordDrill'),
    ...blockBase,
    config: ChordDrillConfigSchema.optional(),
  }),
  z.object({
    activity: z.literal('earDegree'),
    ...blockBase,
    config: EarDegreeConfigSchema.optional(),
  }),
  z.object({
    activity: z.literal('progressionQuiz'),
    ...blockBase,
    config: ProgressionQuizConfigSchema.optional(),
  }),
  z.object({ activity: z.literal('songs'), ...blockBase, config: SongsConfigSchema.optional() }),
  z.object({ activity: z.literal('rhythm'), ...blockBase, config: RhythmConfigSchema.optional() }),
  z.object({
    activity: z.literal('melodyEcho'),
    ...blockBase,
    config: MelodyEchoConfigSchema.optional(),
  }),
  z.object({
    activity: z.literal('checkpoint'),
    ...blockBase,
    config: CheckpointConfigSchema.optional(),
  }),
  z.object({ activity: z.literal('free'), ...blockBase, config: FreeConfigSchema.optional() }),
]);
export type PracticeBlock = z.infer<typeof PracticeBlockSchema>;

export const MilestoneSchema = z.object({
  id: IdSchema,
  text: z.string().min(1),
});
export type Milestone = z.infer<typeof MilestoneSchema>;

const sumMinutes = (blocks: readonly PracticeBlock[]): number =>
  blocks.reduce((acc, b) => acc + b.minutes, 0);

export const PhaseSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export type Phase = z.infer<typeof PhaseSchema>;

/** Tuần (1–9) → giai đoạn (1–4) theo docs/CURRICULUM.md. */
export const phaseOfWeek = (index: number): Phase =>
  index <= 2 ? 1 : index <= 5 ? 2 : index <= 7 ? 3 : 4;

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const WeekdaySchema = z.enum(WEEKDAYS);
export type Weekday = z.infer<typeof WeekdaySchema>;

const PercentSchema = z.number().int().min(0).max(100);

/** % đúng cần đạt ở từng phần của bài kiểm tra cuối tuần. */
export const CheckpointTargetsSchema = z.object({
  ear: PercentSchema,
  quiz: PercentSchema,
  melody: PercentSchema,
  drill: PercentSchema,
});
export type CheckpointTargets = z.infer<typeof CheckpointTargetsSchema>;

/** Hoạt động dùng được khi không có đàn (điện thoại + tai nghe). */
export const NO_INSTRUMENT_ACTIVITIES = [
  'earDegree',
  'progressionQuiz',
  'melodyEcho',
  'free',
] as const;

const isNoInstrumentBlock = (b: PracticeBlock): boolean =>
  (NO_INSTRUMENT_ACTIVITIES as readonly string[]).includes(b.activity) &&
  !(b.activity === 'progressionQuiz' && b.config?.answerMode === 'play');

export const RoadmapWeekSchema = z
  .object({
    index: z.number().int().min(1).max(9),
    phase: PhaseSchema,
    /** Thứ Hai đầu tuần, ISO yyyy-mm-dd. */
    startDate: z.iso.date(),
    title: z.string().min(1),
    goals: z.array(z.string().min(1)).min(1),
    milestones: z.array(MilestoneSchema).min(1),
    /** Buổi ngắn 30 phút (có đàn). */
    plan30: z.array(PracticeBlockSchema).min(1),
    /** Buổi chuẩn 40 phút: khởi động 5, tai 10, giai điệu 10, drill 5, bài thật 10. */
    plan40: z.array(PracticeBlockSchema).min(1),
    /** Buổi không có đàn 15–20 phút: chỉ earDegree / progressionQuiz (choice) / melodyEcho / free. */
    planNoInstrument: z.array(PracticeBlockSchema).min(1),
    /** Buổi ngày kiểm tra: có đúng 1 khối checkpoint. */
    planCheckpoint: z.array(PracticeBlockSchema).min(1),
    /** Ngày trong tuần làm bài kiểm tra (ngày thứ 7 của tuần tính từ thứ Hai). */
    checkpointDay: WeekdaySchema,
    checkpointTargets: CheckpointTargetsSchema,
    /** Ngày thi cuối khóa (chỉ tuần 9), ISO yyyy-mm-dd; trùng checkpointDay. */
    examDate: z.iso.date().optional(),
  })
  .refine((w) => sumMinutes(w.plan30) === 30, {
    message: 'plan30 phải đúng 30 phút',
    path: ['plan30'],
  })
  .refine((w) => sumMinutes(w.plan40) === 40, {
    message: 'plan40 phải đúng 40 phút',
    path: ['plan40'],
  })
  .refine((w) => w.plan40.some((b) => b.activity === 'melodyEcho'), {
    message: 'plan40 phải có khối melodyEcho',
    path: ['plan40'],
  })
  .refine(
    (w) => {
      const m = sumMinutes(w.planNoInstrument);
      return m >= 15 && m <= 20;
    },
    { message: 'planNoInstrument phải 15–20 phút', path: ['planNoInstrument'] },
  )
  .refine((w) => w.planNoInstrument.every(isNoInstrumentBlock), {
    message:
      'planNoInstrument chỉ được dùng earDegree / progressionQuiz (choice) / melodyEcho / free',
    path: ['planNoInstrument'],
  })
  .refine((w) => w.planCheckpoint.filter((b) => b.activity === 'checkpoint').length === 1, {
    message: 'planCheckpoint phải có đúng 1 khối checkpoint',
    path: ['planCheckpoint'],
  })
  .refine((w) => w.phase === phaseOfWeek(w.index), {
    message: 'phase không khớp tuần',
    path: ['phase'],
  });
export type RoadmapWeek = z.infer<typeof RoadmapWeekSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

export const RoadmapSchema = z
  .array(RoadmapWeekSchema)
  .length(9)
  .superRefine((weeks, ctx) => {
    weeks.forEach((w, i) => {
      if (w.index !== i + 1) {
        ctx.addIssue({ code: 'custom', message: 'index phải tăng dần từ 1', path: [i, 'index'] });
      }
      const start = Date.parse(`${w.startDate}T00:00:00Z`);
      if (new Date(start).getUTCDay() !== 1) {
        ctx.addIssue({ code: 'custom', message: 'startDate phải là thứ Hai', path: [i] });
      }
      const prev = weeks[i - 1];
      if (prev && start - Date.parse(`${prev.startDate}T00:00:00Z`) !== 7 * DAY_MS) {
        ctx.addIssue({ code: 'custom', message: 'các tuần phải liên tiếp', path: [i] });
      }
    });
    weeks.forEach((w, i) => {
      if (w.examDate) {
        const start = Date.parse(`${w.startDate}T00:00:00Z`);
        const offset = (Date.parse(`${w.examDate}T00:00:00Z`) - start) / DAY_MS;
        if (WEEKDAYS[offset] !== w.checkpointDay) {
          ctx.addIssue({
            code: 'custom',
            message: 'examDate phải rơi vào checkpointDay của tuần',
            path: [i, 'examDate'],
          });
        }
      }
      const prev = weeks[i - 1];
      if (prev) {
        for (const k of ['ear', 'quiz', 'melody', 'drill'] as const) {
          if (w.checkpointTargets[k] < prev.checkpointTargets[k]) {
            ctx.addIssue({
              code: 'custom',
              message: `checkpointTargets.${k} không được giảm`,
              path: [i, 'checkpointTargets', k],
            });
          }
        }
      }
    });
    const ids = weeks.flatMap((w) => w.milestones.map((m) => m.id));
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'milestone id bị trùng' });
    }
  });

/* ------------------------------------------------------------------ */
/* Giáo án: cấp giai điệu, giai đoạn, quy trình gỡ bài                  */
/* ------------------------------------------------------------------ */

export const MelodyLevelSchema = z
  .object({
    id: MelodyLevelIdSchema,
    name: z.string().min(1),
    description: z.string().min(1),
    /** Số nốt mỗi câu [ít nhất, nhiều nhất]. */
    noteCount: z.tuple([z.number().int().min(2), z.number().int().max(16)]),
    /** Giai đoạn bắt đầu dùng cấp này. */
    phase: PhaseSchema,
  })
  .refine((l) => l.noteCount[0] <= l.noteCount[1], {
    message: 'noteCount phải tăng dần',
    path: ['noteCount'],
  });
export type MelodyLevel = z.infer<typeof MelodyLevelSchema>;

export const RhythmLevelSchema = z.object({
  id: RhythmLevelIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  /** Giai đoạn bắt đầu dùng cấp này. */
  phase: PhaseSchema,
});
export type RhythmLevel = z.infer<typeof RhythmLevelSchema>;

export const CurriculumPhaseSchema = z.object({
  phase: PhaseSchema,
  name: z.string().min(1),
  weeks: z.tuple([z.number().int().min(1).max(9), z.number().int().min(1).max(9)]),
  ear: z.string().min(1),
  melody: z.string().min(1),
  hands: z.string().min(1),
  realSongs: z.string().min(1),
  melodyLevels: z.array(MelodyLevelIdSchema).min(1),
});
export type CurriculumPhase = z.infer<typeof CurriculumPhaseSchema>;

export const ProtocolStepSchema = z.object({
  step: z.number().int().min(1).max(6),
  title: z.string().min(1),
  instruction: z.string().min(1),
  tip: z.string().min(1),
});
export type ProtocolStep = z.infer<typeof ProtocolStepSchema>;

/* ------------------------------------------------------------------ */
/* Điệu đệm                                                            */
/* ------------------------------------------------------------------ */

/**
 * Vai trò nốt trong một ô của lưới:
 * R = nốt gốc (bass), 5 = quãng 5, 8 = quãng 8 (gốc lên 1 quãng tám), 3 = quãng 3,
 * 10 = quãng 10 (quãng 3 lên 1 quãng tám), chord = cả hợp âm (thế gần),
 * chord-high = hợp âm ở quãng cao hơn. null = nghỉ / ngân.
 */
export const PATTERN_CELLS = ['R', '5', '8', '3', '10', 'chord', 'chord-high'] as const;
export const PatternCellSchema = z.enum(PATTERN_CELLS).nullable();
export type PatternCell = z.infer<typeof PatternCellSchema>;

export const AccompPatternSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    timeSignature: z.enum(['4/4', '6/8', '12/8']),
    /** Số phách đếm trong 1 ô nhịp (12/8 = 4 phách chấm dôi, 6/8 = 2). */
    beatsPerBar: z.number().int().min(1),
    /** Số ô trong 1 phách (4/4 = 4 nốt móc kép, 6/8 & 12/8 = 3 nốt móc đơn). */
    stepsPerBeat: z.number().int().min(1),
    /** Đơn vị tính BPM. */
    beatUnit: z.enum(['quarter', 'dottedQuarter']),
    steps: z.number().int().min(1),
    bpmRange: z.tuple([z.number().int().min(30), z.number().int().max(200)]),
    left: z.array(PatternCellSchema),
    right: z.array(PatternCellSchema),
    description: z.string().min(1),
    tips: z.array(z.string().min(1)).min(1),
  })
  .refine((p) => p.left.length === p.steps && p.right.length === p.steps, {
    message: 'left/right phải có đúng `steps` ô',
  })
  .refine((p) => p.steps % (p.beatsPerBar * p.stepsPerBeat) === 0, {
    message: 'steps phải là bội của beatsPerBar × stepsPerBeat',
    path: ['steps'],
  })
  .refine((p) => p.bpmRange[0] < p.bpmRange[1], {
    message: 'bpmRange phải tăng dần',
    path: ['bpmRange'],
  });
export type AccompPattern = z.infer<typeof AccompPatternSchema>;

/* ------------------------------------------------------------------ */
/* Bài hát mẫu (ChordPro)                                               */
/* ------------------------------------------------------------------ */

export const SongSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    /** Tone gốc, ví dụ "C", "G", "F". */
    key: KeyNameSchema,
    tempo: z.number().int().min(30).max(200),
    timeSignature: z.enum(['4/4', '6/8', '12/8']),
    patternId: IdSchema,
    progressionIds: z.array(IdSchema).min(1),
    /** Luôn true: lời là lời mẫu tự viết, không phải bài hát thật. */
    sampleLyrics: z.literal(true),
    chordpro: z.string().min(1),
  })
  .refine((s) => /\{title:[^}]+\}/.test(s.chordpro), {
    message: 'chordpro thiếu {title:}',
    path: ['chordpro'],
  })
  .refine((s) => s.chordpro.includes(`{key: ${s.key}}`), {
    message: 'chordpro {key:} phải khớp key',
    path: ['chordpro'],
  })
  .refine((s) => s.chordpro.includes(`{tempo: ${s.tempo}}`), {
    message: 'chordpro {tempo:} phải khớp tempo',
    path: ['chordpro'],
  })
  .refine((s) => /\[[A-G][^\]]*\]/.test(s.chordpro), {
    message: 'chordpro phải có hợp âm [X] trong lời',
    path: ['chordpro'],
  });
export type Song = z.infer<typeof SongSchema>;

/* ------------------------------------------------------------------ */
/* Giáo trình piano (bài tập + tiểu phẩm tự soạn)                       */
/* ------------------------------------------------------------------ */

/** Ô "ngân tiếp" nốt/hợp âm của ô trước (dấu nối / chấm dôi / nốt dài hơn 1 ô). */
export const LESSON_HOLD = '~' as const;

const MidiNoteSchema = z.number().int().min(21).max(108);

/**
 * Một ô của bản nhạc giáo trình. Độ dài 1 ô = 1 phách / `subdivision`:
 * số = 1 nốt MIDI, mảng = hợp âm (bấm cùng lúc), null = dấu lặng, `~` = ngân tiếp ô trước.
 */
export const LessonCellSchema = z.union([
  MidiNoteSchema,
  z.array(MidiNoteSchema).min(1),
  z.null(),
  z.literal(LESSON_HOLD),
]);
export type LessonCell = z.infer<typeof LessonCellSchema>;

/** Số phách đếm trong 1 ô nhịp (12/8 = 4 phách chấm dôi). */
export const LESSON_BEATS_PER_BAR = { '4/4': 4, '3/4': 3, '12/8': 4 } as const;

/** LessonScore vẽ 8 ô mỗi dòng nhạc. */
export const LESSON_CELLS_PER_SYSTEM = 8;

const lessonCellsPerBar = (l: {
  timeSignature: keyof typeof LESSON_BEATS_PER_BAR;
  subdivision?: number;
}) => LESSON_BEATS_PER_BAR[l.timeSignature] * (l.subdivision ?? 1);

const holdsFollowSound = (cells: readonly LessonCell[]): boolean =>
  cells.every((c, i) => {
    if (c !== LESSON_HOLD) return true;
    const prev = cells[i - 1];
    return prev !== undefined && prev !== null;
  });

export const BookLessonSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    /** Tuần lộ trình bắt đầu dùng bài (1–9). */
    week: z.number().int().min(1).max(9),
    /** Tempo theo phách: nốt đen (4/4, 3/4) hoặc nốt đen chấm dôi (12/8). */
    bpm: z.number().int().min(30).max(200),
    /** Tên giọng hiển thị, ví dụ "Sol trưởng · Mi thứ". */
    keyLabel: z.string().min(1),
    /** Hóa biểu: dương = số dấu thăng, âm = số dấu giáng (0 = không dấu / ghi dấu hóa bất thường). */
    keySignature: z.number().int().min(-7).max(7),
    timeSignature: z.enum(['4/4', '3/4', '12/8']),
    /** Số ô mỗi phách: 1 = nốt đen, 2 = móc đơn, 3 = chùm ba (12/8). Mặc định 1. */
    subdivision: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    theory: z.string().min(1),
    steps: z.array(z.string().min(1)).min(1),
    check: z.string().min(1),
    right: z.array(LessonCellSchema).min(1),
    left: z.array(LessonCellSchema).min(1),
    /** Số ngón theo từng ô (0 = không ghi). */
    fingers: z
      .object({
        right: z.array(z.number().int().min(0).max(5)),
        left: z.array(z.number().int().min(0).max(5)),
      })
      .optional(),
  })
  .refine((l) => l.right.length === l.left.length, {
    message: 'right/left phải dài bằng nhau',
    path: ['left'],
  })
  .refine((l) => l.right.length % lessonCellsPerBar(l) === 0, {
    message: 'số ô phải là bội của số ô mỗi ô nhịp (nhịp × subdivision)',
    path: ['right'],
  })
  .refine((l) => l.right.length % LESSON_CELLS_PER_SYSTEM === 0, {
    message: 'số ô phải là bội của 8 (LessonScore vẽ 8 ô mỗi dòng)',
    path: ['right'],
  })
  .refine((l) => l.timeSignature !== '12/8' || l.subdivision === 3, {
    message: '12/8 cần subdivision 3',
    path: ['subdivision'],
  })
  .refine((l) => holdsFollowSound(l.right) && holdsFollowSound(l.left), {
    message: 'ô "~" phải đứng sau một nốt/hợp âm (hoặc "~" khác)',
    path: ['right'],
  })
  .refine(
    (l) =>
      !l.fingers ||
      (l.fingers.right.length === l.right.length && l.fingers.left.length === l.left.length),
    { message: 'fingers phải có đúng số ô', path: ['fingers'] },
  );
export type BookLessonData = z.infer<typeof BookLessonSchema>;
