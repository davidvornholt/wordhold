import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { books } from './books';
import { courses } from './courses';
import { answerDirectionEnum } from './directions';
import { pages } from './pages';
import { units } from './units';

// A structured vocabulary entry, not a flashcard.
export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    bookId: uuid('book_id').notNull(),
    // A unit is optional: a novel's words live directly in the book. A book
    // or unit outlives the photo it was captured from, so deleting a page
    // only clears provenance. Deleting a book or unit that still holds
    // vocabulary is refused rather than silently taking the words with it.
    unitId: uuid('unit_id'),
    pageId: uuid('page_id').references(() => pages.id, {
      onDelete: 'set null',
    }),
    targetText: text('target_text').notNull(),
    nativeText: text('native_text').notNull(),
    // For a term: what a typed definition must state to count, derived from
    // `native_text` and editable by the learner. Null until derived, and
    // always null in a language course.
    keyPoints: text('key_points').array(),
    // For a word: synonyms and antonyms in the target language. Null until
    // the textbook page, the learner or a reviewed suggestion settles the
    // list; empty once settled for a word that has none. Always null outside
    // a language course.
    synonyms: text('synonyms').array(),
    antonyms: text('antonyms').array(),
    // For a word: where learners most often misspell it, as the AI package's
    // spelling pitfalls. Null until derived, empty once derived for a word
    // without one, and null again when the word is respelled. Always null
    // outside a language course.
    spellingPitfalls: jsonb('spelling_pitfalls'),
    // The version of what the editors show: both texts and the related
    // words. Every save of them adds one, and a save made from an editor that
    // loaded an older version is refused instead of undoing the newer one.
    revision: integer('revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'entries_book_course_books_id_course_fk',
      columns: [table.bookId, table.courseId],
      foreignColumns: [books.id, books.courseId],
    }).onDelete('restrict'),
    // A word's unit must belong to the word's book.
    foreignKey({
      name: 'entries_unit_book_units_id_book_fk',
      columns: [table.unitId, table.bookId],
      foreignColumns: [units.id, units.bookId],
    }).onDelete('restrict'),
    index('entries_course_id').on(table.courseId),
    index('entries_book_id').on(table.bookId, table.unitId),
    index('entries_page_id').on(table.pageId),
  ],
);

export const exampleSources = ['textbook', 'generated'] as const;
export type ExampleSource = (typeof exampleSources)[number];
export const exampleSourceEnum = pgEnum('example_source', exampleSources);

export const entryExamples = pgTable(
  'entry_examples',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    targetText: text('target_text').notNull(),
    nativeText: text('native_text'),
    source: exampleSourceEnum('source').notNull().default('textbook'),
    position: integer('position').notNull().default(0),
    audioProfile: text('audio_profile'),
    audioPath: text('audio_path'),
  },
  (table) => [
    index('entry_examples_entry_id').on(
      table.entryId,
      table.position,
      table.id,
    ),
    check(
      'entry_examples_audio_complete',
      sql`(${table.audioProfile} is null) = (${table.audioPath} is null)`,
    ),
  ],
);

export const answerSources = ['textbook', 'manual', 'judge'] as const;
export type AnswerSource = (typeof answerSources)[number];
export const answerSourceEnum = pgEnum('answer_source', answerSources);

// The deterministic grading path: one row per accepted rendering, per
// direction. Seeded from the textbook at import; grown by judge write-back,
// so repeated correct answers stop costing model calls.
export const acceptedAnswers = pgTable(
  'accepted_answers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    direction: answerDirectionEnum('direction').notNull(),
    text: text('text').notNull(),
    normalized: text('normalized').notNull(),
    source: answerSourceEnum('source').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('accepted_answers_entry_direction_normalized').on(
      table.entryId,
      table.direction,
      table.normalized,
    ),
  ],
);

export const entryAudio = pgTable(
  'entry_audio',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    voice: text('voice').notNull(),
    path: text('path').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('entry_audio_entry_voice').on(table.entryId, table.voice),
  ],
);
