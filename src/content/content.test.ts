import { chordPitchClasses, parseChordSymbol, progressionInKey, transpose } from '@/engine';
import {
  AccompPatternSchema,
  BookLessonSchema,
  DEGREE_REGEX,
  KEY_NAMES,
  LESSON_HOLD,
  EXAM_DATE,
  MELODY_LEVEL_IDS,
  PracticeBlockSchema,
  ProgressionSchema,
  RoadmapWeekSchema,
  ROADMAP_END,
  ROADMAP_START,
  RoadmapSchema,
  curriculumPhases,
  lessonBook,
  lessonCellsPerBar,
  lessonEvents,
  lessonForWeek,
  lessonSequence,
  melodyLevels,
  patterns,
  progressions,
  roadmap,
  songProtocol,
  songs,
  strings,
  t,
  validateContent,
  type KeyName,
  type PracticeBlock,
} from './index';

describe('content', () => {
  it('validateContent() passes on all seeds', () => {
    expect(() => validateContent()).not.toThrow();
  });

  it('has the required progressions with exact degree strings', () => {
    const byId = new Map(progressions.map((p) => [p.id, p.degrees]));
    expect(byId.get('p-1-5-6-4')).toEqual(['1', '5', '6m', '4']);
    expect(byId.get('p-canon')).toEqual(['1', '5', '6m', '3m', '4', '1', '4', '5']);
    expect(byId.get('p-bass-down')).toEqual(['1', '5/7', '6m', '6m/5', '4', '1/3', '2m', '5']);
    expect(byId.get('p-2-5-1')).toEqual(['2m7', '57', '1maj7']);
    expect(byId.get('p-37-6')).toEqual(['37', '6m']);
    expect(byId.get('p-4-4m-1')).toEqual(['4', '4m', '1']);
    expect(byId.get('p-1-17-4')).toEqual(['1', '17', '4']);
    expect(progressions.filter((p) => p.quizable).length).toBeGreaterThanOrEqual(8);
  });

  it('degree regex accepts/rejects as documented', () => {
    for (const ok of [
      '1',
      '6m',
      '5/7',
      '6m/5',
      'b7',
      '#4dim',
      '1maj7',
      '2m7',
      '5sus4',
      '1add9',
      '3M',
      '2M/#4',
    ]) {
      expect(DEGREE_REGEX.test(ok)).toBe(true);
    }
    for (const bad of ['0', '8', 'vi', '6min', '5/', '/5', '6MM', '3Mm']) {
      expect(DEGREE_REGEX.test(bad)).toBe(false);
    }
  });

  it('every progression realises to its exampleInC via the engine', () => {
    for (const p of progressions) {
      expect(progressionInKey(p.degrees, 'C'), p.id).toEqual(p.exampleInC.split(/\s+/));
    }
  });

  it('sample songs round-trip through transpose(+2, -2)', () => {
    const chordsOf = (text: string): string[] =>
      [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1] ?? '');
    const fingerprint = (sym: string): string => {
      const parsed = parseChordSymbol(sym);
      expect(parsed, sym).not.toBeNull();
      const pcs = [...chordPitchClasses(sym)].sort((a, b) => a - b).join(',');
      return `${pcs}|${parsed?.bass ?? ''}`;
    };
    for (const s of songs) {
      const original = chordsOf(s.chordpro);
      expect(original.length, s.id).toBeGreaterThan(0);
      const up = transpose(s.chordpro, 2);
      expect(up).not.toBe(s.chordpro);
      const back = chordsOf(transpose(up, -2));
      expect(back).toHaveLength(original.length);
      back.forEach((sym, i) => {
        const orig = original[i] ?? '';
        expect(chordPitchClasses(sym), `${s.id}: ${orig}`).toEqual(chordPitchClasses(orig));
        expect(fingerprint(sym)).toBe(fingerprint(orig));
      });
    }
  });

  it('roadmap spans 9 weeks from 2026-12-07 to 2027-02-06', () => {
    expect(roadmap).toHaveLength(9);
    expect(roadmap[0]?.startDate).toBe(ROADMAP_START);
    expect(roadmap[8]?.startDate).toBe('2027-02-01');
    expect(ROADMAP_END).toBe('2027-02-06');
    const w1Drill = roadmap[0]?.plan40.find((b) => b.activity === 'chordDrill');
    expect(w1Drill?.activity === 'chordDrill' && w1Drill.config?.keys.length).toBe(6);
  });

  it('roadmap follows the 4-phase curriculum', () => {
    expect(roadmap.map((w) => w.phase)).toEqual([1, 1, 2, 2, 2, 3, 3, 4, 4]);
    const sum = (blocks: readonly { minutes: number }[]) =>
      blocks.reduce((a, b) => a + b.minutes, 0);
    for (const w of roadmap) {
      expect(sum(w.plan30), `w${w.index}`).toBe(30);
      expect(sum(w.plan40), `w${w.index}`).toBe(40);
      expect(sum(w.planNoInstrument)).toBeGreaterThanOrEqual(15);
      expect(sum(w.planNoInstrument)).toBeLessThanOrEqual(20);
      expect(w.planCheckpoint.filter((b) => b.activity === 'checkpoint')).toHaveLength(1);
      // Buổi chuẩn 40': khởi động → tai → giai điệu → drill → bài thật.
      expect(w.plan40[2]?.activity, `w${w.index}`).toBe('melodyEcho');
      expect(w.plan40[3]?.activity, `w${w.index}`).toBe('chordDrill');
      expect(['songs', 'free']).toContain(w.plan40[4]?.activity);
    }
    expect(roadmap.slice(0, 8).every((w) => w.checkpointDay === 'sun')).toBe(true);
    const last = roadmap[8];
    expect(last?.examDate).toBe(EXAM_DATE);
    expect(last?.checkpointDay).toBe('sat');
    expect(roadmap[0]?.checkpointTargets.ear).toBe(60);
    expect(last?.checkpointTargets.ear).toBeGreaterThanOrEqual(85);
    expect(last?.checkpointTargets.drill).toBeLessThanOrEqual(90);
  });

  it('melody levels, phases and song protocol', () => {
    expect(melodyLevels.map((l) => l.id)).toEqual([...MELODY_LEVEL_IDS]);
    expect(curriculumPhases.flatMap((p) => p.melodyLevels)).toEqual([...MELODY_LEVEL_IDS]);
    expect(songProtocol.map((s) => s.step)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const w of roadmap) {
      const allowed = new Set(
        curriculumPhases.flatMap((p) => (p.phase <= w.phase ? p.melodyLevels : [])),
      );
      for (const b of [...w.plan30, ...w.plan40, ...w.planNoInstrument]) {
        if (b.activity === 'melodyEcho') {
          for (const lvl of b.config?.levels ?? [])
            expect(allowed.has(lvl), `w${w.index} ${lvl}`).toBe(true);
        }
      }
    }
  });

  it('new practice blocks validate', () => {
    expect(
      PracticeBlockSchema.safeParse({
        activity: 'melodyEcho',
        minutes: 10,
        config: { levels: ['m1', 'm2'], randomKey: true, keys: ['C', 'G'] },
      }).success,
    ).toBe(true);
    expect(
      PracticeBlockSchema.safeParse({
        activity: 'melodyEcho',
        minutes: 10,
        config: { levels: ['m9'], randomKey: true },
      }).success,
    ).toBe(false);
    expect(
      PracticeBlockSchema.safeParse({
        activity: 'checkpoint',
        minutes: 25,
        config: { ear: 20, quiz: 10, melody: 10, drill: 20 },
      }).success,
    ).toBe(true);
    expect(PracticeBlockSchema.safeParse({ activity: 'checkpoint', minutes: 25 }).success).toBe(
      true,
    );
  });

  it('patterns have the right grid sizes', () => {
    const byId = new Map(patterns.map((p) => [p.id, p]));
    expect(byId.get('ballad-rai')?.steps).toBe(16);
    expect(byId.get('pop-moc-nhip')?.steps).toBe(16);
    expect(byId.get('slow-rock-12-8')?.steps).toBe(12);
  });

  it('songs are marked as sample lyrics and use ChordPro directives', () => {
    expect(songs).toHaveLength(3);
    for (const s of songs) {
      expect(s.sampleLyrics).toBe(true);
      expect(s.title).toContain('lời mẫu');
      expect(s.chordpro).toMatch(/\{key: [A-G]/);
      expect(s.chordpro).toMatch(/\{tempo: \d+\}/);
    }
  });

  it('strings cover every screen and t() interpolates', () => {
    for (const k of [
      'common',
      'nav',
      'home',
      'drill',
      'ear',
      'quiz',
      'songs',
      'rhythm',
      'log',
      'device',
      'settings',
      'errors',
      'shortcuts',
      'feedback',
      'theory',
      'melody',
      'today',
      'checkpoint',
      'inputSource',
      'sync',
      'protocol',
    ] as const) {
      expect(strings[k]).toBeTruthy();
    }
    expect(strings.feedback.correct).toBe('Đúng!');
    expect(strings.theory.inversions[1]).toBe('đảo 1');
    expect(t(strings.common.minutes, { n: 30 })).toBe('30 phút');
    expect(t(strings.drill.promptInversion, { chord: 'E♭', inversion: 'đảo 1' })).toBe(
      'E♭ – đảo 1',
    );
    expect(t('{a} {b}', { a: 1 })).toBe('1 {b}');
    // Chữ thật dạng `{title: …}` / `{…}` không bị t() coi là placeholder.
    expect(t(strings.songs.missingTitle, { title: 'X' })).toBe(strings.songs.missingTitle);
    expect(t(strings.songs.reasonBadDirective, { text: '{foo}' })).toBe(
      'lệnh {…} không hợp lệ "{foo}"',
    );
    expect(t(strings.shortcuts.keys.digitsN, { n: 4 })).toBe('1–4');
    expect(t(strings.today.daysToTet, { days: 65 })).toBe('Còn 65 ngày tới Tết');
    expect(t(strings.device.micHearing, { note: 'A4', cents: -3 })).toBe('Đang nghe: A4 (-3 cent)');
    expect(strings.device.micSection).toBe('Micro (đàn cơ / organ)');
    expect(strings.activities.melodyEcho).toBe('Đàn lại giai điệu');
  });

  it('schemas reject malformed seeds', () => {
    const base = progressions[0];
    expect(ProgressionSchema.safeParse({ ...base, degrees: ['1', 'vi'] }).success).toBe(false);
    expect(ProgressionSchema.safeParse({ ...base, exampleInC: 'C G' }).success).toBe(false);
    const pat = patterns[0];
    expect(AccompPatternSchema.safeParse({ ...pat, left: pat?.left.slice(1) }).success).toBe(false);
    const week = roadmap[0];
    expect(RoadmapWeekSchema.safeParse({ ...week, plan30: week?.plan30.slice(1) }).success).toBe(
      false,
    );
    expect(RoadmapWeekSchema.safeParse({ ...week, plan40: week?.plan40.slice(1) }).success).toBe(
      false,
    );
    expect(RoadmapWeekSchema.safeParse({ ...week, phase: 3 }).success).toBe(false);
    // Buổi không đàn không được có chordDrill hay đố vòng kiểu 'play'.
    expect(
      RoadmapWeekSchema.safeParse({
        ...week,
        planNoInstrument: [{ activity: 'chordDrill', minutes: 20 }],
      }).success,
    ).toBe(false);
    expect(
      RoadmapWeekSchema.safeParse({
        ...week,
        planNoInstrument: [
          {
            activity: 'progressionQuiz',
            minutes: 20,
            config: {
              progressionIds: ['p-1-5-6-4', 'p-6-4-1-5'],
              answerMode: 'play',
              randomKey: true,
            },
          },
        ],
      }).success,
    ).toBe(false);
    // checkpointTargets không được giảm giữa các tuần.
    const broken = roadmap.map((w, i) =>
      i === 4 ? { ...w, checkpointTargets: { ...w.checkpointTargets, ear: 10 } } : w,
    );
    expect(RoadmapSchema.safeParse(broken).success).toBe(false);
  });

  it('roadmap phủ tone dần: 6 tone tuần 1–2, 9 tone tuần 3, đủ 12 từ tuần 4', () => {
    const common = ['C', 'G', 'F', 'D', 'Bb', 'A'];
    const week3 = [...common, 'E', 'Eb', 'Ab'];
    const keysOf = (b: PracticeBlock): readonly KeyName[] => {
      switch (b.activity) {
        case 'chordDrill':
          return [...(b.config?.keys ?? []), ...(b.config?.minorRoots ?? [])];
        case 'earDegree':
        case 'progressionQuiz':
        case 'melodyEcho':
          return b.config?.keys ?? KEY_NAMES;
        default:
          return [];
      }
    };
    const plans = (i: number) => {
      const w = roadmap[i]!;
      return [...w.plan30, ...w.plan40, ...w.planNoInstrument].filter(
        (b) => b.activity !== 'free' && b.activity !== 'songs' && b.activity !== 'rhythm',
      );
    };
    for (const i of [0, 1]) {
      for (const b of plans(i)) {
        if (b.activity === 'chordDrill') {
          expect(b.config?.keys).toEqual(common);
          expect(b.config?.minorRoots).toEqual(['A', 'E', 'D', 'B', 'G', 'F#']);
        } else {
          expect(
            keysOf(b).every((k) => common.includes(k)),
            `w${i + 1} ${b.activity}`,
          ).toBe(true);
        }
      }
    }
    const w1Drill = roadmap[0]!.plan40[3];
    const w2Drill = roadmap[1]!.plan40[3];
    expect(w1Drill?.activity === 'chordDrill' && w1Drill.config?.targetMs).toBe(3000);
    expect(w1Drill?.activity === 'chordDrill' && w1Drill.config?.inversions).toEqual([0]);
    expect(w2Drill?.activity === 'chordDrill' && w2Drill.config?.targetMs).toBe(2500);
    for (const b of plans(2)) {
      if (b.activity === 'chordDrill') expect(b.config?.keys).toEqual(week3);
      else
        expect(
          keysOf(b).every((k) => week3.includes(k)),
          `w3 ${b.activity}`,
        ).toBe(true);
    }
    const w4Drill = roadmap[3]!.plan40[3];
    expect(w4Drill?.activity === 'chordDrill' && w4Drill.config?.keys).toHaveLength(12);
    // Mốc 12 tone < 2 giây nằm ở tuần 4–5, không còn ở tuần 1–2.
    const ids = roadmap.map((w) => w.milestones.map((m) => m.id));
    expect(ids[3]).toContain('w4-drill-12');
    expect(ids[4]).toContain('w5-drill-12-fast');
    // Tai giọng thứ tuần 3–5; giai điệu nhắc tiết tấu từ tuần 3.
    for (const i of [2, 3, 4]) {
      expect(
        [...roadmap[i]!.plan30, ...roadmap[i]!.planNoInstrument].some(
          (b) => b.activity === 'earDegree' && b.note?.includes('giọng thứ'),
        ),
      ).toBe(true);
    }
    for (const w of roadmap.slice(2)) {
      for (const b of [...w.plan30, ...w.plan40]) {
        if (b.activity === 'melodyEcho') expect(b.note).toContain('tiết tấu');
      }
    }
  });

  it('giáo trình: ~10 bài hợp lệ, có phím đen, nhịp móc đơn và 12/8', () => {
    expect(lessonBook.length).toBeGreaterThanOrEqual(9);
    for (const lesson of lessonBook) {
      expect(BookLessonSchema.safeParse(lesson).success, lesson.id).toBe(true);
      expect(lesson.right.length % lessonCellsPerBar(lesson)).toBe(0);
    }
    const ids = lessonBook.map((l) => l.id);
    for (const id of [
      'fifths-sharp',
      'fifths-flat',
      'harmonic-minor',
      'ballad-g-em',
      'bass-walkdown',
      'pop-syncopation-f',
      'slowrock-d',
      'lantern',
      'river',
      'evening',
    ]) {
      expect(ids).toContain(id);
    }
    // Không còn bài nào chỉ toàn phím trắng.
    const black = new Set([1, 3, 6, 8, 10]);
    const hasBlack = (l: (typeof lessonBook)[number]) =>
      lessonEvents(l).some((e) => e.notes.some((n) => black.has(n % 12)));
    expect(lessonBook.filter((l) => l.id !== 'bass-walkdown').every(hasBlack)).toBe(true);
    expect(lessonBook.find((l) => l.id === 'slowrock-d')?.timeSignature).toBe('12/8');
    // Nốt dẫn ♯7 trong gam thứ hòa âm: G♯ (Am), D♯ (Em), C♯ (Dm).
    const hm = lessonBook.find((l) => l.id === 'harmonic-minor')!;
    const hmNotes = new Set(lessonEvents(hm).flatMap((e) => e.notes.map((n) => n % 12)));
    for (const pc of [8, 3, 1]) expect(hmNotes.has(pc)).toBe(true);
    // Tương thích trang hiện tại.
    expect(lessonForWeek(9).id).toBe('evening');
    expect(lessonSequence(lessonForWeek(6), 'left').slice(0, 4)).toEqual([
      [48],
      [48, 52, 55],
      [],
      [48, 52, 55],
    ]);
  });

  it('lessonEvents gộp ô ngân thành trường độ; schema bắt lỗi ô ngân', () => {
    const evening = lessonBook.find((l) => l.id === 'evening')!;
    const first = lessonEvents(evening, 'right')[0];
    expect(first).toEqual({ hand: 'right', start: 0, cells: 3, notes: [69] }); // A4 đen chấm dôi
    const last = lessonEvents(evening, 'right').at(-1);
    expect(last?.cells).toBe(8);
    const base = { ...evening, right: [...evening.right], left: [...evening.left] };
    expect(
      BookLessonSchema.safeParse({ ...base, right: [LESSON_HOLD, ...base.right.slice(1)] }).success,
    ).toBe(false);
    expect(BookLessonSchema.safeParse({ ...base, left: base.left.slice(1) }).success).toBe(false);
    expect(BookLessonSchema.safeParse({ ...base, timeSignature: '12/8' }).success).toBe(false);
  });
});
