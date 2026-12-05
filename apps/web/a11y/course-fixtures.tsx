import type { ReactNode } from 'react';
import type {
  CourseOutline,
  DirectionProgress,
  VocabularyEntry,
  WordProgress,
} from '../src/features/courses/schemas/course-units';
import { CourseOverview } from '../src/features/courses/ui/course-overview';
import { DirectionPlan } from '../src/features/courses/ui/direction-plan';
import { progressSummary } from '../src/features/courses/ui/progress-status';
import { QuickEntry } from '../src/features/courses/ui/quick-entry';
import { useOwnerTimeZone } from '../src/shared/dates/owner-time-zone';
import { directionLabel } from '../src/shared/directions';
import { countNoun } from '../src/shared/format/count';
import { itemsInNextSection } from '../src/shared/session/section-policy';
import { Button } from '../src/shared/ui/button';
import { BesideKey, KeyLabel } from '../src/shared/ui/key-label';
import { LetterFloor } from '../src/shared/ui/letter-floor';
import { PageLayout } from '../src/shared/ui/page-layout';
import { pageSummaryClass, rowLinkClass } from '../src/shared/ui/page-styles';
import {
  courseOutline,
  currentBook,
  dueUnit,
  emptyUnit,
  englishSubject,
  type FixtureWord,
  fixtureEntry,
  mixedUnit,
  novelBook,
  novelEntries,
  unintroducedUnit,
} from './course-fixture-data';
import { examSummaries } from './exam-fixture-data';
import { FixtureExamSection } from './exam-fixtures';
import {
  fixtureBackControl,
  fixtureControl,
  fixtureKey,
  fixtureSettingsControl,
} from './fixture-controls';
import { type FixtureState, navigateToFixture } from './fixture-state';
import {
  FixtureNewVocabularyForm,
  FixturePlaceVocabulary,
} from './word-entry-fixture';
import { useFixtureEntries } from './word-entry-fixture-data';

const coursePrimaryAction = (
  emptyVocabulary: boolean,
  practiceAvailable: boolean,
) => {
  if (emptyVocabulary) {
    return fixtureKey('Seite fotografieren', 'import');
  }
  if (practiceAvailable) {
    return fixtureKey('6 Karten üben', 'practice');
  }
  // The key is labelled without its direction, which stands beside it.
  return (
    <>
      <Button
        enter={true}
        onClick={() => navigateToFixture('learn')}
        variant="primary"
      >
        <KeyLabel beside=" · Englisch → Deutsch">
          2 Vokabeln kennenlernen
        </KeyLabel>
      </Button>
      <BesideKey>Englisch → Deutsch</BesideKey>
    </>
  );
};

type CourseFixtureProps = {
  readonly emptyVocabulary?: boolean;
  readonly practiceAvailable?: boolean;
  readonly withoutBooks?: boolean;
};

const fixtureOutline = ({
  emptyVocabulary,
  withoutBooks,
}: CourseFixtureProps): CourseOutline => {
  if (withoutBooks === true) {
    return { books: [], units: [] };
  }
  return emptyVocabulary === true
    ? { books: [currentBook], units: [emptyUnit] }
    : courseOutline;
};

// Whatever name is typed, the flow opens the one new book the fixtures have.
const openNewBook = () => {
  navigateToFixture('book-new');
  return Promise.resolve();
};

export const CourseFixture = ({
  emptyVocabulary = false,
  practiceAvailable = true,
  withoutBooks = false,
}: CourseFixtureProps) => {
  const outline = fixtureOutline({ emptyVocabulary, withoutBooks });
  const noVocabulary = emptyVocabulary || withoutBooks;
  const { entries, createEntry } = useFixtureEntries(
    noVocabulary ? [] : novelEntries,
  );
  const { books, units } = outline;
  return (
    <PageLayout
      backControl={fixtureBackControl('Übersicht', 'dashboard')}
      title="English A2"
      titleAction={fixtureSettingsControl('course-settings')}
    >
      <CourseOverview
        createBook={openNewBook}
        importAction={
          noVocabulary
            ? null
            : fixtureControl('Seite fotografieren', 'import', 'quiet')
        }
        heap={{
          name: 'english-a2',
          language: englishSubject.targetLanguage,
        }}
        languageLabel="Englisch"
        outline={outline}
        primaryAction={coursePrimaryAction(noVocabulary, practiceAvailable)}
        quickEntry={
          books.length === 0 ? null : (
            <QuickEntry
              outline={outline}
              renderForm={(place) => (
                <FixtureNewVocabularyForm
                  createEntry={(draft) =>
                    createEntry(
                      draft,
                      books.find((book) => book.id === place.bookId) ??
                        currentBook,
                      units.find((unit) => unit.id === place.unitId) ?? null,
                    )
                  }
                  entries={entries}
                />
              )}
            />
          )
        }
        renderBookLink={(book) => (
          <button
            className={rowLinkClass}
            onClick={() =>
              navigateToFixture(
                book.id === novelBook.id ? 'book-novel' : 'book',
              )
            }
            type="button"
          >
            {book.name}
          </button>
        )}
        examSection={
          <FixtureExamSection exams={examSummaries} subject={englishSubject} />
        }
        vocabularyAction={fixtureControl('Vokabelliste', 'vocabulary', 'quiet')}
      />
    </PageLayout>
  );
};

// A page's key that leads into one direction: the direction stands beside
// the key and stays part of its name.
const fixtureDirectionKey = (
  label: string,
  direction: DirectionProgress,
  destination: FixtureState,
) => (
  <Button
    enter={true}
    onClick={() => navigateToFixture(destination)}
    variant="primary"
  >
    <KeyLabel
      beside={` · ${directionLabel(direction.direction, englishSubject)}`}
    >
      {label}
    </KeyLabel>
  </Button>
);

// What is not learned yet in a book or unit lies on its page's floor.
export const FixtureFloor = ({
  place,
}: {
  readonly place: { readonly id: string; readonly unintroduced: number };
}) => (
  <LetterFloor
    language={englishSubject.targetLanguage}
    loose={place.unintroduced}
    name={place.id}
  />
);

// A book's or unit's learning paths, with its actions as fixture controls.
export const FixtureDirectionPlan = ({
  progress,
  floor,
}: {
  readonly progress: WordProgress;
  readonly floor: ReactNode;
}) => (
  <DirectionPlan
    floor={floor}
    progress={progress}
    renderLearnAction={(direction, variant) => {
      const label = `${countNoun(itemsInNextSection(direction.unintroduced), 'Vokabel', 'Vokabeln')} kennenlernen`;
      return variant === 'primary'
        ? fixtureDirectionKey(label, direction, 'learn')
        : fixtureControl(label, 'learn', variant);
    }}
    renderScheduledAction={(direction) =>
      fixtureDirectionKey(
        `${countNoun(direction.due + direction.firstReviews, 'Karte', 'Karten')} üben`,
        direction,
        'practice',
      )
    }
    subject={englishSubject}
  />
);

type UnitFixtureProps = {
  readonly state?: 'mixed' | 'unintroduced' | 'due' | 'empty';
};

const unitsByState = {
  mixed: mixedUnit,
  unintroduced: unintroducedUnit,
  due: dueUnit,
  empty: emptyUnit,
} as const;

const unitEntry = (index: number, word: FixtureWord): VocabularyEntry =>
  fixtureEntry(index, word, currentBook, mixedUnit);

const entriesByState: Record<
  NonNullable<UnitFixtureProps['state']>,
  ReadonlyArray<VocabularyEntry>
> = {
  mixed: [
    unitEntry(1, ['memory', 'die Erinnerung', true]),
    unitEntry(2, ['holiday', 'die Ferien', false]),
  ],
  unintroduced: Array.from({ length: unintroducedUnit.entries }, (_, index) =>
    unitEntry(index + 1, [
      `new word ${index + 1}`,
      `neues Wort ${index + 1}`,
      false,
    ]),
  ),
  due: [unitEntry(1, ['memory', 'die Erinnerung', true])],
  empty: [],
};

// One unit screen holds both learning paths and its selectable vocabulary.
export const UnitFixture = ({ state = 'mixed' }: UnitFixtureProps) => {
  const unit = unitsByState[state];
  const timeZone = useOwnerTimeZone();
  return (
    <PageLayout
      backControl={fixtureBackControl(currentBook.name, 'book')}
      title={unit.name}
    >
      <p className={pageSummaryClass}>
        {`${currentBook.name} · ${progressSummary(unit, timeZone)}`}
      </p>
      {unit.directions.length === 0 ? (
        <FixtureFloor place={unit} />
      ) : (
        <FixtureDirectionPlan
          floor={<FixtureFloor place={unit} />}
          progress={unit}
        />
      )}
      <FixturePlaceVocabulary
        book={currentBook}
        initialEntries={entriesByState[state]}
        unit={unit}
      />
    </PageLayout>
  );
};
