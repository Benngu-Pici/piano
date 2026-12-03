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

/* ------------------------------------------------------------------ */
/* Vòng hòa âm                                                          */
/* ------------------------------------------------------------------ */

export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type Difficulty = z.infer<typeof DifficultySchema>;

const IdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id phải là kebab-case');

export const ProgressionSchema = z
  .object({
    id: IdSchema,
    /** Tên tiếng Việt hiển thị, ví dụ "Vòng 1–5–6–4". */
    name: z.string().min(1),
    /** Ký hiệu bậc ngắn gọn để hiển thị, ví dụ "1–5–6–4". */
    label: z.string().min(1),
    degrees: z.array(DegreeStringSchema).min(2),
    /** Tên hợp âm ở tone C, cách nhau bằng dấu cách; số lượng khớp `degrees`. */
    exampleInC: z.string().min(1),
    description: z.string().min(1),
    /** Dùng được cho F3 (Đố vòng hòa âm): vòng ngắn ~3–4 hợp âm, dễ phân biệt. */
    quizable: z.boolean(),
    difficulty: DifficultySchema,
    tags: z.array(z.string().min(1)),
  })
  .refine((p) => p.exampleInC.trim().split(/\s+/).length === p.degrees.length, {
    message: 'exampleInC phải có đúng số hợp âm bằng degrees',
    path: ['exampleInC'],
  });
export type Progression = z.infer<typeof ProgressionSchema>;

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
});
export type ChordDrillConfig = z.infer<typeof ChordDrillConfigSchema>;

export const EarDegreeConfigSchema = z.object({
  /** note = 1 nốt giai điệu, bass = nốt bass, chord = hợp âm theo bậc. */
  mode: z.enum(['note', 'bass', 'chord']),
  degrees: z.array(DegreeNumberSchema).min(2),
  randomKey: z.boolean(),
});
export type EarDegreeConfig = z.infer<typeof EarDegreeConfigSchema>;

export const ProgressionQuizConfigSchema = z.object({
  progressionIds: z.array(IdSchema).min(2),
  /** choice = chọn đáp án, play = đàn lại trên MIDI. */
  answerMode: z.enum(['choice', 'play']),
  randomKey: z.boolean(),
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

export const RoadmapWeekSchema = z
  .object({
    index: z.number().int().min(1).max(9),
    /** Thứ Hai đầu tuần, ISO yyyy-mm-dd. */
    startDate: z.iso.date(),
    title: z.string().min(1),
    goals: z.array(z.string().min(1)).min(1),
    milestones: z.array(MilestoneSchema).min(1),
    plan30: z.array(PracticeBlockSchema).min(1),
    plan60: z.array(PracticeBlockSchema).min(1),
  })
  .refine((w) => sumMinutes(w.plan30) === 30, {
    message: 'plan30 phải đúng 30 phút',
    path: ['plan30'],
  })
  .refine((w) => sumMinutes(w.plan60) === 60, {
    message: 'plan60 phải đúng 60 phút',
    path: ['plan60'],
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
    const ids = weeks.flatMap((w) => w.milestones.map((m) => m.id));
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'milestone id bị trùng' });
    }
  });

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
