import { describe, expect, it } from 'bun:test';
import { ttsAudioProfile } from '@wordhold/ai/tts/speech-text';
import { Database } from '@wordhold/db/client';
import {
  testDatabaseLayer,
  withMigratedTestDatabase,
} from '@wordhold/db/testing/postgres-test-database';
import { Effect, Layer } from 'effect';
import { seedOwner } from '../../../shared/testing/owner-fixture';
import {
  AudioGenerationStore,
  AudioGenerationStoreLive,
} from './audio-generation-store';

const ownerId = 'owner';

const courseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const pageId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const unitId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const bookId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const abbreviationEntryId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const plainEntryId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const seedAudioTargets = Effect.gen(function* () {
  const sql = yield* Database;
  yield* seedOwner(ownerId);
  yield* sql`
    insert into courses (owner_id, id, name, target_language)
    values (${ownerId}, ${courseId}, 'French', 'fr')
  `;
  yield* sql`
    insert into pages (id, course_id, image_path)
    values (${pageId}, ${courseId}, 'page.png')
  `;
  yield* sql`
    insert into books (id, course_id, name, position)
    values (${bookId}, ${courseId}, 'Buch', 0)
  `;
  yield* sql`
    insert into units (id, course_id, book_id, name, position)
    values (${unitId}, ${courseId}, ${bookId}, 'Unit 1', 0)
  `;
  yield* sql`
    insert into entries (id, course_id, book_id, unit_id, page_id, target_text, native_text)
    values
      (${abbreviationEntryId}, ${courseId}, ${bookId}, ${unitId}, ${pageId}, 'donner qc à qn.', 'jemandem etwas geben'),
      (${plainEntryId}, ${courseId}, ${bookId}, ${unitId}, ${pageId}, 'mémoire', 'Erinnerung')
  `;
  yield* sql`
    insert into entry_audio (entry_id, voice, path)
    values
      (${abbreviationEntryId}, 'Lea', 'audio/old-abbreviation.mp3'),
      (${plainEntryId}, ${ttsAudioProfile('mémoire', 'fr')}, 'audio/current-plain.mp3')
  `;
});

describe('AudioGenerationStoreLive', () => {
  it('lists only audio whose pronunciation profile is missing', async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          yield* seedAudioTargets;
          const store = yield* AudioGenerationStore;

          expect(yield* store.listMissingForPage(pageId)).toEqual([
            {
              id: abbreviationEntryId,
              targetText: 'donner qc à qn.',
              language: 'fr',
            },
          ]);
        }).pipe(
          Effect.provide(
            AudioGenerationStoreLive.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });

  it("lists no audio for a subject's page", async () => {
    await Effect.runPromise(
      withMigratedTestDatabase((database) => {
        const databaseLayer = testDatabaseLayer(database.url);
        return Effect.gen(function* () {
          const sql = yield* Database;
          yield* seedOwner(ownerId);
          yield* sql`
            insert into courses (owner_id, id, name, kind, target_language, directions)
            values (${ownerId}, ${courseId}, 'Chemie', 'terms', 'de', '{to_native}')
          `;
          yield* sql`
            insert into pages (id, course_id, image_path)
            values (${pageId}, ${courseId}, 'page.png')
          `;
          yield* sql`
            insert into books (id, course_id, name, position)
            values (${bookId}, ${courseId}, 'Buch', 0)
          `;
          yield* sql`
            insert into units (id, course_id, book_id, name, position)
            values (${unitId}, ${courseId}, ${bookId}, 'Begriffe', 0)
          `;
          yield* sql`
            insert into entries
              (id, course_id, book_id, unit_id, page_id, target_text, native_text)
            values
              (${plainEntryId}, ${courseId}, ${bookId}, ${unitId}, ${pageId}, 'Methan', 'CH₄')
          `;
          const store = yield* AudioGenerationStore;

          expect(yield* store.listMissingForPage(pageId)).toEqual([]);
        }).pipe(
          Effect.provide(
            AudioGenerationStoreLive.pipe(Layer.provide(databaseLayer)),
          ),
          Effect.provide(databaseLayer),
        );
      }),
    );
  });
});
