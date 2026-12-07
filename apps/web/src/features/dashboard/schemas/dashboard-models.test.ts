import { describe, expect, it } from 'bun:test';
import {
  busiestCourse,
  type FragileEntry,
  fragileActionLabel,
  fragileCandidates,
  fragileGroups,
  hasAvailablePractice,
  todayActionLabel,
  totalReady,
} from './dashboard-models';

describe('hasAvailablePractice', () => {
  it('rejects a missing or empty queue', () => {
    expect(hasAvailablePractice(undefined)).toBe(false);
    expect(hasAvailablePractice({ ready: 0 })).toBe(false);
  });

  it('accepts a non-empty next section', () => {
    expect(hasAvailablePractice({ ready: 1 })).toBe(true);
  });
});

describe('totalReady', () => {
  it('sums ready cards across courses', () => {
    const perCourse = [{ ready: 4 }, { ready: 0 }, { ready: 7 }];
    const sum = perCourse.reduce((total, stats) => total + stats.ready, 0);
    expect(totalReady(perCourse)).toBe(sum);
    expect(totalReady([])).toBe(0);
  });
});

describe('busiestCourse', () => {
  it('picks the course with the most ready cards', () => {
    expect(
      busiestCourse([
        { courseId: 'a', ready: 4 },
        { courseId: 'b', ready: 7 },
        { courseId: 'c', ready: 7 },
      ]),
    ).toEqual({ courseId: 'b', ready: 7 });
  });

  it('returns nothing when no course has cards ready', () => {
    expect(busiestCourse([{ courseId: 'a', ready: 0 }])).toBeUndefined();
  });
});

describe('todayActionLabel', () => {
  const french = { name: 'Französisch', ready: 20 };
  const latin = { name: 'Latein', ready: 1 };
  const otherCourses = 15;

  it('stays plain when the course holds every ready card', () => {
    expect(todayActionLabel(french, french.ready)).toBe('Jetzt üben');
  });

  it('names the course and its own count otherwise', () => {
    expect(todayActionLabel(french, french.ready + otherCourses)).toBe(
      'Französisch üben · 20 Karten',
    );
    expect(todayActionLabel(latin, latin.ready + otherCourses)).toBe(
      'Latein üben · 1 Karte',
    );
  });
});

const fragile = (
  entryId: string,
  course: Pick<FragileEntry, 'courseId' | 'courseKind' | 'courseName'>,
): FragileEntry => ({
  ...course,
  entryId,
  targetText: entryId,
  nativeText: entryId,
  failures: 2,
  nativeAskedToday: false,
  targetAskedToday: false,
});

const spanish = {
  courseId: 'spanish',
  courseKind: 'language',
  courseName: 'Spanisch',
} as const;
const chemistry = {
  courseId: 'chemistry',
  courseKind: 'terms',
  courseName: 'Chemie',
} as const;

describe('fragileGroups', () => {
  it('collects each course’s entries in the order of its most fragile one', () => {
    expect(
      fragileGroups([
        fragile('a', chemistry),
        fragile('b', spanish),
        fragile('c', chemistry),
      ]),
    ).toEqual([
      { ...chemistry, entryIds: ['a', 'c'] },
      { ...spanish, entryIds: ['b'] },
    ]);
  });
});

describe('fragileActionLabel', () => {
  it('stays plain when one course holds every entry', () => {
    expect(fragileActionLabel({ ...spanish, entryIds: ['a', 'b'] }, 1)).toBe(
      'Wackelkandidaten üben',
    );
  });

  it('names the course and its own count otherwise', () => {
    expect(fragileActionLabel({ ...spanish, entryIds: ['a', 'b'] }, 2)).toBe(
      'Spanisch üben · 2 Vokabeln',
    );
    expect(fragileActionLabel({ ...chemistry, entryIds: ['c'] }, 2)).toBe(
      'Chemie üben · 1 Begriff',
    );
  });
});

describe('fragileCandidates', () => {
  const word: FragileEntry = {
    ...spanish,
    entryId: 'word',
    targetText: 'recuerdo',
    nativeText: 'Erinnerung',
    failures: 2,
    nativeAskedToday: false,
    targetAskedToday: false,
  };
  const term: FragileEntry = {
    ...chemistry,
    entryId: 'term',
    targetText: 'Katalysator',
    nativeText: 'Ein Stoff, der eine Reaktion beschleunigt.',
    failures: 3,
    nativeAskedToday: true,
    targetAskedToday: false,
  };
  const courses = [
    {
      id: 'spanish',
      name: 'Spanisch',
      kind: 'language',
      targetLanguage: 'es',
    },
    { id: 'chemistry', name: 'Chemie', kind: 'terms', targetLanguage: 'de' },
  ] as const;
  const asked = (...directions: ReadonlyArray<'to_target' | 'to_native'>) => [
    {
      courseId: 'spanish',
      directions: directions.map((direction) => ({
        direction,
        due: 0,
        firstReviews: 0,
        ready: 0,
        nextDueAt: null,
      })),
    },
  ];

  it('shows the German side of a word that is asked for in the foreign language', () => {
    expect(fragileCandidates([word], asked('to_target'), courses)).toEqual([
      { entry: word, text: 'Erinnerung', language: undefined },
    ]);
    expect(fragileCandidates([word], [], courses)).toEqual([
      { entry: word, text: 'Erinnerung', language: undefined },
    ]);
  });

  it('shows the foreign side of a word that is only asked for in German', () => {
    expect(fragileCandidates([word], asked('to_native'), courses)).toEqual([
      { entry: word, text: 'recuerdo', language: 'es' },
    ]);
  });

  it('shows the side that the card asked today asks with', () => {
    const both = asked('to_target', 'to_native');
    expect(
      fragileCandidates([{ ...word, nativeAskedToday: true }], both, courses),
    ).toEqual([
      {
        entry: { ...word, nativeAskedToday: true },
        text: 'recuerdo',
        language: 'es',
      },
    ]);
    expect(
      fragileCandidates([{ ...word, targetAskedToday: true }], both, courses),
    ).toEqual([
      {
        entry: { ...word, targetAskedToday: true },
        text: 'Erinnerung',
        language: undefined,
      },
    ]);
  });

  it('leaves out a word whose cards in both directions may be asked today', () => {
    expect(
      fragileCandidates(
        [{ ...word, nativeAskedToday: true, targetAskedToday: true }],
        asked('to_target', 'to_native'),
        courses,
      ),
    ).toEqual([]);
  });

  it('shows a term without its definition', () => {
    expect(fragileCandidates([term], [], courses)).toEqual([
      { entry: term, text: 'Katalysator', language: undefined },
    ]);
  });
});
