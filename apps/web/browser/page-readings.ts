// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Locator and Page through playwright/test, a chain Biome does not follow.
import type { Locator, Page } from '@playwright/test';
import type { ExtractedEntryData } from '@wordhold/ai/extraction/schema';
import { productionModelId } from '@wordhold/ai/providers/anthropic';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import {
  type SampleBook,
  type SampleCourse,
  word,
} from '../src/features/sample-data/content/sample-models';
import { courseIdOf, writeImportSession } from './page-photos';

// Photographed vocabulary pages the model has already read, waiting on the
// verification screen as the capture screen leaves them, and what became of
// their words once imported. Writing a page directly skips the upload, which
// the capture journeys cover, and lets each journey choose what was read.

export type PageReading = {
  // The unit heading the model saw, if any.
  readonly unitName?: string;
  readonly entries: ReadonlyArray<ExtractedEntryData>;
};

// A page in its own one-page import session. A null reading is a page whose
// reading failed or has not finished.
export const writeReadPage = (input: {
  readonly ownerId: string;
  readonly courseName: string;
  readonly reading: PageReading | null;
}) =>
  Effect.gen(function* () {
    const courseId = yield* courseIdOf(input.ownerId, input.courseName);
    const { pageIds } = yield* writeImportSession({
      courseId,
      capturedAt: new Date(),
      pages: [
        {
          reading:
            input.reading === null
              ? null
              : {
                  page: { ...input.reading, overallConfidence: 0.9 },
                  modelId: productionModelId,
                },
        },
      ],
    });
    const [pageId] = pageIds;
    if (pageId === undefined) {
      return yield* Effect.die('The page was not written.');
    }
    return pageId;
  });

// A unit no sample course holds: an empty one, or the holding unit for
// unsorted words that older databases still have, placed after the book's
// other units.
export const addUnit = (input: {
  readonly ownerId: string;
  readonly bookName: string;
  readonly unitName: string;
  readonly holding?: boolean;
}) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const rows = yield* sql<{ readonly id: string }>`
      insert into units (course_id, book_id, name, position, is_holding)
      select books.course_id, books.id, ${input.unitName},
        (select coalesce(max(position) + 1, 0) from units
          where book_id = books.id),
        ${input.holding ?? false}
      from books
      join courses on courses.id = books.course_id
      where courses.owner_id = ${input.ownerId}
        and books.name = ${input.bookName}
      returning id`;
    const [unit] = rows;
    if (unit === undefined) {
      return yield* Effect.die(`No book named ${input.bookName}.`);
    }
    return unit.id;
  });

// A line the model read, with the sure confidence most lines get.
export const readWord = (
  targetText: string,
  nativeText: string,
  details: Partial<ExtractedEntryData> = {},
): ExtractedEntryData => ({
  targetText,
  nativeText,
  confidence: 0.95,
  ...details,
});

// What a page's words became once it was imported: each entry with the book
// and unit it was filed into.
export const importedEntries = (pageId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    return yield* sql<{
      readonly targetText: string;
      readonly book: string;
      readonly unit: string | null;
      readonly synonyms: ReadonlyArray<string> | null;
      readonly antonyms: ReadonlyArray<string> | null;
    }>`
      select entries.target_text as "targetText", books.name as book,
        units.name as unit, entries.synonyms, entries.antonyms
      from entries
      join books on books.id = entries.book_id
      left join units on units.id = entries.unit_id
      where entries.page_id = ${pageId}
      order by entries.created_at, entries.id`;
  });

// Where each imported word went, by word, since one import stores them all at
// the same moment and in no particular order.
export const filing = (
  entries: ReadonlyArray<{
    readonly targetText: string;
    readonly book: string;
    readonly unit: string | null;
  }>,
) =>
  Object.fromEntries(
    entries.map(({ targetText, book, unit }) => [
      targetText,
      unit === null ? book : `${book} · ${unit}`,
    ]),
  );

export const pageStatus = (pageId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const rows = yield* sql<{ readonly status: string }>`
      select status from pages where id = ${pageId}`;
    return rows[0]?.status;
  });

// Green Line 3 received words last, so a page starts there. Green Line 2
// has a unit of the same name, to tell the two books apart.
export const textbookCourse = (
  storedWords: {
    readonly greenLine2?: SampleBook['units'][number]['words'];
    readonly greenLine3?: SampleBook['units'][number]['words'];
  } = {},
): SampleCourse => ({
  kind: 'language',
  name: 'Englisch',
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [
    {
      name: 'Green Line 2',
      units: [
        {
          name: 'Unit 2',
          words: [
            word('the garden', 'der Garten', 'met'),
            ...(storedWords.greenLine2 ?? []),
          ],
        },
      ],
      words: [],
    },
    {
      name: 'Green Line 3',
      units: [
        {
          name: 'Unit 2',
          words: [
            word('the harbour', 'der Hafen', 'met'),
            ...(storedWords.greenLine3 ?? []),
          ],
        },
        { name: 'Unit 3', words: [word('the beach', 'der Strand', 'met')] },
      ],
      words: [],
    },
  ],
});

// A travel page as the model read it: the running head names book and unit,
// one line was hard to read, and two lines print no example. The words
// without an example are chosen for these journeys, so the fake model's scripts
// match only their own requests.
export const travelPage = {
  unitName: '  GREEN LINE 3 ·  Unit   2  ',
  entries: [
    readWord('journey', 'Reise', {
      example: 'The journey takes three hours.',
      exampleTranslation: 'Die Reise dauert drei Stunden.',
    }),
    readWord('luggage', 'Gepäck', {
      example: 'Leave your luggage at reception.',
      exampleTranslation: 'Lass dein Gepäck an der Rezeption.',
    }),
    readWord('to set off', 'aufbrechen', {
      example: 'We set off before sunrise.',
      exampleTranslation: 'Wir brachen vor Sonnenaufgang auf.',
    }),
    readWord('lighthouse keeper', 'Leuchtturmwärter', { confidence: 0.64 }),
    readWord('booked up', 'ausgebucht', {
      example: 'The guest house is booked up.',
      exampleTranslation: 'Die Pension ist ausgebucht.',
    }),
    readWord('sightseeing', 'Besichtigung', {
      example: 'We went sightseeing in York.',
      exampleTranslation: 'Wir haben in York Sehenswürdigkeiten besichtigt.',
    }),
    readWord('to miss the train', 'den Zug verpassen', {
      example: 'Hurry up or we will miss the train.',
    }),
    readWord('tide table', 'Gezeitentafel'),
    readWord('scenic', 'malerisch', {
      example: 'We took the scenic route along the coast.',
    }),
    readWord('youth hostel', 'Jugendherberge', {
      example: 'The youth hostel has a shared kitchen.',
    }),
    readWord('abroad', 'im Ausland', {
      example: 'She is studying abroad this year.',
    }),
    readWord('souvenir', 'Andenken', {
      example: 'I bought a small souvenir at the museum.',
    }),
  ],
};

// The verification screen's ledger rows and filing pickers.
export const ledgerRows = (page: Page) => page.locator('form li[data-row-id]');
export const bookPicker = (page: Page) =>
  page.getByLabel('Buch', { exact: true });
export const unitPicker = (page: Page, label = 'Einheit') =>
  page.getByLabel(label, { exact: true });
// What a picker shows, such as "Unit 2 (1 Vokabel)" for a unit.
export const chosen = (picker: Locator) => picker.locator('option:checked');

// A page that prints no unit heading and one word.
export const memoryPage: PageReading = {
  entries: [
    readWord('memory', 'Erinnerung', {
      example: 'A lasting memory.',
      exampleTranslation: 'Eine bleibende Erinnerung.',
    }),
  ],
};

// Opens the verification screen of a new memory page in the member's
// Englisch course.
export const openMemoryPage = async (
  page: Page,
  database: <A, E>(effect: Effect.Effect<A, E, Database>) => Promise<A>,
  ownerId: string,
) => {
  const pageId = await database(
    writeReadPage({ ownerId, courseName: 'Englisch', reading: memoryPage }),
  );
  await page.goto(`/pages/${pageId}/verify`);
  return pageId;
};
