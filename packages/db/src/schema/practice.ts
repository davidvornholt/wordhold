import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  // biome-ignore lint/suspicious/noDeprecatedImports: Only the positional overload is deprecated; this file calls the object form Drizzle recommends.
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { courses } from './courses';
import { type AnswerDirection, answerDirectionEnum } from './directions';
import { entries } from './entries';
import { examRounds } from './exams';

export const cardStates = ['new', 'learning', 'review', 'relearning'] as const;
export type CardState = (typeof cardStates)[number];
export const cardStateEnum = pgEnum('card_state', cardStates);

// One FSRS-scheduled card per (entry, direction). The server derives each FSRS
// value from a grading outcome; the client never supplies the number.
export const cards = pgTable(
  'cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    direction: answerDirectionEnum('direction').notNull(),
    // When the learner first met this entry in the learning pass, null until
    // then. Deliberately not folded into `state`: `state` says where the card
    // stands in the FSRS state machine, this says whether the person has ever
    // seen the entry at all. A card that has not been introduced is never
    // scheduled, never counted, and never asked. A synonym or antonym card
    // has no learning pass: it takes the time its word was first met.
    introducedAt: timestamp('introduced_at', { withTimezone: true }),
    state: cardStateEnum('state').notNull().default('new'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    // Double precision, so a stored memory is exactly the one the scheduler
    // computed and replaying a card's answers reproduces it.
    stability: doublePrecision('stability'),
    // FSRS-7's short-term memory trace, set with `stability`.
    stabilityFast: doublePrecision('stability_fast'),
    difficulty: doublePrecision('difficulty'),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    scheduledDays: doublePrecision('scheduled_days').notNull().default(0),
    learningSteps: integer('learning_steps').notNull().default(0),
    lastReviewedAt: timestamp('last_reviewed_at', { withTimezone: true }),
    revision: integer('revision').notNull().default(0),
  },
  (table) => [
    uniqueIndex('cards_entry_direction').on(table.entryId, table.direction),
  ],
);

// Where an answer came from. `scheduled` is the ordinary session queue;
// `drill` is a unit drilled on purpose, which is worth practising but is not
// evidence that the schedule asked for the entry. Statistics have to be able
// to tell them apart.
export const reviewModes = ['scheduled', 'drill'] as const;
export type ReviewMode = (typeof reviewModes)[number];
export const reviewModeEnum = pgEnum('review_mode', reviewModes);

// The cards a test round asks, fixed when it starts: the test's cards in its
// directions that had been learned by then.
export const examRoundCards = pgTable(
  'exam_round_cards',
  {
    roundId: uuid('round_id')
      .notNull()
      .references(() => examRounds.id, { onDelete: 'cascade' }),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.roundId, table.cardId] }),
    index('exam_round_cards_card_id').on(table.cardId),
  ],
);

// Full review log: FSRS parameter fitting and the dashboard's fragile-entry
// list both need per-review history, not just current card state.
export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    rating: smallint('rating').notNull(),
    mode: reviewModeEnum('mode').notNull().default('scheduled'),
    answerText: text('answer_text').notNull(),
    grading: jsonb('grading'),
    elapsedMs: integer('elapsed_ms'),
    // The test round the answer was given in, if any. A round's score is its
    // cards' first answers in it. Deleting the test keeps the answers as
    // ordinary practice.
    examRoundId: uuid('exam_round_id').references(() => examRounds.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('reviews_card_id').on(table.cardId, table.reviewedAt),
    index('reviews_exam_round_id')
      .on(table.examRoundId, table.cardId, table.reviewedAt)
      .where(sql`${table.examRoundId} is not null`),
  ],
);

// Judge verdicts cached per (entry, direction, normalized answer): repeating
// the same wrong answer never re-bills a model call.
export const judgeCache = pgTable(
  'judge_cache',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    direction: answerDirectionEnum('direction').notNull(),
    normalizedAnswer: text('normalized_answer').notNull(),
    verdict: jsonb('verdict').notNull(),
    model: text('model').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('judge_cache_entry_direction_answer').on(
      table.entryId,
      table.direction,
      table.normalizedAnswer,
    ),
  ],
);

// Words picked to learn or practise together, such as a selection in the
// vocabulary list or a test's unlearned words. The study screen's address
// names the row instead of carrying every entry ID, which would outgrow the
// limits on a request's size. A row never changes.
export const studySelections = pgTable(
  'study_selections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    entryIds: uuid('entry_ids').array().notNull(),
    // The directions a test asks, so its words are learned and practised
    // only in those. Null leaves every direction open.
    directions: answerDirectionEnum('directions')
      .array()
      .$type<Array<AnswerDirection>>(),
    // The cards missed in a test's last round, so practising its mistakes
    // asks only those and not every direction of their words.
    cardIds: uuid('card_ids').array(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('study_selections_created_at').on(table.createdAt),
    index('study_selections_course_id').on(table.courseId),
    check(
      'study_selections_entry_ids_non_empty',
      sql`cardinality(${table.entryIds}) > 0`,
    ),
    check(
      'study_selections_directions_non_empty',
      sql`${table.directions} is null or cardinality(${table.directions}) > 0`,
    ),
    check(
      'study_selections_card_ids_non_empty',
      sql`${table.cardIds} is null or cardinality(${table.cardIds}) > 0`,
    ),
  ],
);
