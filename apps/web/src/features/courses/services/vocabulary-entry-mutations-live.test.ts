import { describe, expect, it } from 'bun:test';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect } from 'effect';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import type { NewExampleData } from '../../../shared/vocabulary/entry-fields';
import type { UpdateVocabularyEntryData } from '../schemas/entry-changes';
import { VocabularyEntryStore } from './vocabulary-entry-store';

const ownerId = 'owner';

const courseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherCourseId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const bookId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const otherBookId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const unitId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const practisedReps = 3;
const wordAudio = 'audio/word-old.mp3';
const exampleAudio = 'audio/example-old.mp3';

const example = {
  targetText: 'Ce voyage est un bon souvenir.',
  nativeText: 'Diese Reise ist eine schöne Erinnerung.',
  source: 'textbook',
} satisfies NewExampleData;

const runStoreTest = <A, E>(
  effect: Effect.Effect<A, E, Database | VocabularyEntryStore>,
) =>
  Effect.runPromise(
    withMigratedTestDatabase((database) => {
      const databaseLayer = testDatabaseLayer(database.url);
      return effect.pipe(
        Effect.provide(VocabularyEntryStore.live),
        Effect.provide(databaseLayer),
      );
    }),
  );

// Saves as an editor would that was opened just before: with the revision the
// entry has now. Each save adds one, so a run of saves cannot reuse a number.
const updateFresh = (input: Omit<UpdateVocabularyEntryData, 'revision'>) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const store = yield* VocabularyEntryStore;
    const [row] = yield* sql<{
      readonly revision: number;
    }>`select revision from entries where id = ${input.entryId}`;
    return yield* store.update({ ...input, revision: row?.revision ?? 0 });
  });

const seedCourses = Effect.gen(function* () {
  const sql = yield* Database;
  yield* seedOwner(ownerId);
  yield* sql`
    insert into courses (owner_id, id, name, target_language)
    values (${ownerId}, ${courseId}, 'French', 'fr'), (${ownerId}, ${otherCourseId}, 'Spanish', 'es')
  `;
  yield* sql`
    insert into books (id, course_id, name, position)
    values (${bookId}, ${courseId}, 'Découvertes 3', 0),
      (${otherBookId}, ${otherCourseId}, 'Encuentros 1', 0)
  `;
  yield* sql`
    insert into units (id, course_id, book_id, name, position)
    values (${unitId}, ${courseId}, ${bookId}, 'Unité 1', 0)
  `;
});

// A word as it looks after some practice: its cards have a history, the
// judge accepted an alternative, and both the word and its example have
// pronunciation.
const practisedWord = (targetText: string, nativeText: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const store = yield* VocabularyEntryStore;
    const created = yield* store.create({
      courseId,
      bookId,
      unitId,
      targetText,
      nativeText,
      example,
    });
    const entryId = created.kind === 'created' ? created.entryId : '';
    yield* sql`update cards set reps = ${practisedReps} where entry_id = ${entryId}`;
    yield* sql`
      insert into reviews (card_id, rating, answer_text)
      select id, 3, ${targetText} from cards where entry_id = ${entryId}
    `;
    yield* sql`
      insert into accepted_answers
        (entry_id, direction, text, normalized, source)
      values (${entryId}, 'to_native', 'das Andenken', 'das andenken', 'judge'),
        (${entryId}, 'to_native', 'die Gedächtnis', 'die gedächtnis', 'manual')
    `;
    yield* store.storeAudio(entryId, targetText, 'remi', wordAudio);
    yield* sql`
      update entry_examples
      set audio_profile = 'remi', audio_path = ${exampleAudio}
      where entry_id = ${entryId}
    `;
    return entryId;
  });

const storedWord = (entryId: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [entry] = yield* sql<{
      readonly targetText: string;
      readonly nativeText: string;
      readonly bookId: string;
      readonly unitId: string | null;
      readonly synonyms: ReadonlyArray<string> | null;
      readonly antonyms: ReadonlyArray<string> | null;
    }>`select target_text as "targetText", native_text as "nativeText", book_id as "bookId", unit_id as "unitId", synonyms, antonyms from entries where id = ${entryId}`;
    const answers = yield* sql<{
      readonly text: string;
      readonly source: string;
    }>`select text, source from accepted_answers where entry_id = ${entryId} order by text`;
    const examples = yield* sql<{
      readonly targetText: string;
      readonly nativeText: string | null;
      readonly source: string;
      readonly audioPath: string | null;
    }>`select target_text as "targetText", native_text as "nativeText", source, audio_path as "audioPath" from entry_examples where entry_id = ${entryId}`;
    const audio = yield* sql<{
      readonly path: string;
    }>`select path from entry_audio where entry_id = ${entryId}`;
    const cards = yield* sql<{
      readonly reps: number;
      readonly revision: number;
    }>`select reps, revision from cards where entry_id = ${entryId} order by direction`;
    const [reviews] = yield* sql<{ readonly count: number }>`
      select count(*)::int as count from reviews r
      join cards c on c.id = r.card_id
      where c.entry_id = ${entryId}
    `;
    return {
      entry,
      answers,
      examples,
      audio: audio.map((row) => row.path),
      reps: cards.map((card) => card.reps),
      revisions: cards.map((card) => card.revision),
      reviews: reviews?.count,
    };
  });

describe('VocabularyEntryStore corrections', () => {
  it('corrects a word in place and keeps its cards and their history', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        const entryId = yield* practisedWord('la mémoire', 'die Erinnerung');
        const edit = {
          courseId,
          entryId,
          example,
          synonyms: ['la réminiscence'],
          antonyms: [],
        };
        expect(
          yield* updateFresh({
            ...edit,
            targetText: 'le souvenir',
            nativeText: 'die Erinnerung',
          }),
        ).toEqual({
          kind: 'updated',
          wordChanged: true,
          unreferencedFiles: [wordAudio],
        });
        expect(yield* storedWord(entryId)).toEqual({
          entry: {
            targetText: 'le souvenir',
            nativeText: 'die Erinnerung',
            bookId,
            unitId,
            synonyms: ['la réminiscence'],
            antonyms: [],
          },
          // The judge's alternative was accepted for the old word; the
          // learner's own is kept. The new synonym is its card's answer.
          answers: [
            { text: 'die Erinnerung', source: 'textbook' },
            { text: 'die Gedächtnis', source: 'manual' },
            { text: 'la réminiscence', source: 'textbook' },
            { text: 'le souvenir', source: 'textbook' },
          ],
          examples: [{ ...example, audioPath: exampleAudio }],
          audio: [],
          // The synonym card starts new beside the practised ones.
          reps: [practisedReps, practisedReps, 0],
          // Practice grades against the current texts, so an answer to a
          // card shown before the correction is turned away as stale.
          revisions: [1, 1, 0],
          reviews: 2,
        });
      }),
    );
  });

  it('corrects, replaces, removes and adds the example sentence', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        const entryId = yield* practisedWord('la mémoire', 'die Erinnerung');
        const word = {
          courseId,
          entryId,
          targetText: 'la mémoire',
          nativeText: 'die Erinnerung',
          synonyms: null,
          antonyms: null,
        };
        const translated = { ...example, nativeText: 'Die Reise.' };
        expect(yield* updateFresh({ ...word, example: translated })).toEqual({
          kind: 'updated',
          wordChanged: false,
          unreferencedFiles: [],
        });
        expect((yield* storedWord(entryId)).examples).toEqual([
          { ...translated, audioPath: exampleAudio },
        ]);
        // The same sentence marked as written by AI, with and without a new
        // translation, keeps its audio.
        const marked = { ...translated, source: 'generated' } as const;
        yield* updateFresh({ ...word, example: marked });
        expect((yield* storedWord(entryId)).examples).toEqual([
          { ...marked, audioPath: exampleAudio },
        ]);
        yield* updateFresh({ ...word, example: translated });
        const retranslated = { ...example, source: 'generated' } as const;
        yield* updateFresh({ ...word, example: retranslated });
        expect((yield* storedWord(entryId)).examples).toEqual([
          { ...retranslated, audioPath: exampleAudio },
        ]);
        const replaced = {
          targetText: 'Il a une bonne mémoire.',
          nativeText: 'Er hat ein gutes Gedächtnis.',
          source: 'generated',
        } satisfies NewExampleData;
        expect(yield* updateFresh({ ...word, example: replaced })).toEqual({
          kind: 'updated',
          wordChanged: false,
          unreferencedFiles: [exampleAudio],
        });
        expect((yield* storedWord(entryId)).examples).toEqual([
          { ...replaced, audioPath: null },
        ]);
        yield* updateFresh(word);
        expect((yield* storedWord(entryId)).examples).toEqual([]);
        yield* updateFresh({ ...word, example });
        const stored = yield* storedWord(entryId);
        expect(stored.examples).toEqual([{ ...example, audioPath: null }]);
        // Unchanged texts keep every accepted answer and the pronunciation.
        expect(stored.answers.map((answer) => answer.source)).toContain(
          'judge',
        );
        expect(stored.audio).toEqual([wordAudio]);
        // They also leave the cards on screen answerable.
        expect(stored.revisions).toEqual([0, 0]);
      }),
    );
  });
});

describe('VocabularyEntryStore spelling pitfalls', () => {
  it('forgets the spelling pitfalls of a respelled word only', async () => {
    const stored = await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        const sql = yield* Database;
        const entryId = yield* practisedWord('la mémoire', 'die Erinnerung');
        yield* sql`update entries set spelling_pitfalls = '[]'::jsonb where id = ${entryId}`;
        const pitfalls = Effect.map(
          sql<{ readonly pitfalls: unknown }>`
            select spelling_pitfalls as pitfalls from entries
            where id = ${entryId}
          `,
          (rows) => rows[0]?.pitfalls,
        );
        const edit = { courseId, entryId, example, synonyms: [], antonyms: [] };
        yield* updateFresh({
          ...edit,
          targetText: 'la mémoire',
          nativeText: 'das Gedächtnis',
        });
        const afterMeaning = yield* pitfalls;
        yield* updateFresh({
          ...edit,
          targetText: 'le souvenir',
          nativeText: 'das Gedächtnis',
        });
        return [afterMeaning, yield* pitfalls];
      }),
    );
    expect(stored).toEqual([[], null]);
  });
});

describe('VocabularyEntryStore refused corrections', () => {
  it('refuses an exact repeat of another word and a word of another course', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        yield* practisedWord('vous', 'ihr');
        const entryId = yield* practisedWord('merci', 'danke');
        const edit = {
          courseId,
          entryId,
          nativeText: 'danke',
          example,
          synonyms: null,
          antonyms: null,
        };
        expect(yield* updateFresh({ ...edit, targetText: 'vous' })).toEqual({
          kind: 'duplicate',
          location: 'Découvertes 3 · Unité 1',
        });
        expect(
          (yield* updateFresh({ ...edit, targetText: 'merci' })).kind,
        ).toBe('updated');
        expect(
          yield* updateFresh({
            ...edit,
            courseId: otherCourseId,
            targetText: 'gracias',
          }),
        ).toEqual({ kind: 'entry-missing' });
        expect((yield* storedWord(entryId)).entry?.targetText).toBe('merci');
      }),
    );
  });
});

describe('VocabularyEntryStore deletion', () => {
  it('deletes a word with its cards, history and pronunciation', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        const sql = yield* Database;
        const store = yield* VocabularyEntryStore;
        const kept = yield* practisedWord('vous', 'ihr');
        const entryId = yield* practisedWord('la mémoire', 'die Erinnerung');
        expect(
          yield* store.remove({
            courseId: otherCourseId,
            entryIds: [entryId],
          }),
        ).toEqual({ unreferencedFiles: [] });
        const removed = yield* store.remove({ courseId, entryIds: [entryId] });
        expect([...removed.unreferencedFiles].sort()).toEqual([
          exampleAudio,
          wordAudio,
        ]);
        const [left] = yield* sql<{
          readonly entries: number;
          readonly cards: number;
          readonly reviews: number;
          readonly answers: number;
          readonly examples: number;
          readonly audio: number;
        }>`
          select
            (select count(*)::int from entries) as entries,
            (select count(*)::int from cards) as cards,
            (select count(*)::int from reviews) as reviews,
            (select count(*)::int from accepted_answers) as answers,
            (select count(*)::int from entry_examples) as examples,
            (select count(*)::int from entry_audio) as audio
        `;
        // Only the other word's rows remain.
        expect(left).toEqual({
          entries: 1,
          cards: 2,
          reviews: 2,
          answers: 4,
          examples: 1,
          audio: 1,
        });
        expect((yield* storedWord(kept)).entry?.targetText).toBe('vous');
        expect(yield* store.remove({ courseId, entryIds: [entryId] })).toEqual({
          unreferencedFiles: [],
        });
      }),
    );
  });

  it('deletes a selection together and returns the files of each word', async () => {
    await runStoreTest(
      Effect.gen(function* () {
        yield* seedCourses;
        const sql = yield* Database;
        const store = yield* VocabularyEntryStore;
        const kept = yield* practisedWord('vous', 'ihr');
        const first = yield* practisedWord('la mémoire', 'die Erinnerung');
        const second = yield* practisedWord('le voyage', 'die Reise');
        const removed = yield* store.remove({
          courseId,
          entryIds: [first, second],
        });
        expect([...removed.unreferencedFiles].sort()).toEqual([
          exampleAudio,
          exampleAudio,
          wordAudio,
          wordAudio,
        ]);
        const left = yield* sql<{
          readonly id: string;
        }>`select id from entries`;
        expect(left.map((row) => row.id)).toEqual([kept]);
      }),
    );
  });
});
