import { createFileRoute, useRouterState } from '@tanstack/react-router';
import {
  type AnswerDirection,
  answerDirections,
} from '@wordhold/db/schema/directions';
import type { ReactNode } from 'react';
import type { VocabularySearchData } from '../../../features/courses/schemas/vocabulary-search';
import { prepareVocabularyExamples } from '../../../features/courses/services/server-fns';
import { prepareSpellingPitfalls } from '../../../features/courses/services/spelling-pitfall-server-fns';
import { submitAnswer } from '../../../features/practice/services/server-fns';
import { sessionOptions } from '../../../features/practice/services/session-options';
import { SessionRunner } from '../../../features/practice/ui/session-runner';
import { SessionStart } from '../../../features/practice/ui/session-start';
import {
  StudyScheduleNote,
  UnlearnedNotice,
} from '../../../features/practice/ui/unlearned-notice';
import {
  type CourseSubject,
  courseNouns,
  isListCourse,
} from '../../../shared/directions';
import { countNoun } from '../../../shared/format/count';
import { notFoundOnMissingRecord } from '../../../shared/routing/missing-record';
import { focusShell } from '../../../shared/routing/shell';
import { ActionLink } from '../../../shared/ui/action-link';
import { BackLink } from '../../../shared/ui/back-link';
import { Callout } from '../../../shared/ui/callout';
import { FocusLayout } from '../../../shared/ui/focus-layout';
import { RoundNotice } from '../../../shared/ui/round-notice';
import {
  type CoursePlace,
  PlaceBackLink,
  PlacePageLink,
} from './-course-place';
import { StudyLearning } from './-study-learning';
import { parseStudyRouteSearch, studySearch } from './-study-link';
import { loadStudyData } from './-study-loader';

type StudyCourse = CourseSubject & {
  readonly id: string;
  readonly name: string;
};

type StudyOrigin = {
  readonly course: StudyCourse;
  readonly place: CoursePlace | undefined;
  readonly list: VocabularySearchData;
  readonly fromFragile: boolean;
  readonly examId: string | undefined;
};

// A selection is made on a book's or unit's page, in a language's word list,
// or on a subject's or collection's own page, which is its list of entries.
// The way back leads to where it was made, with the list's filter and place
// as they were. The overview's Wackelkandidaten lead back to the overview,
// and a test's unlearned or missed words back to the test.
const StudySelectionControl = ({
  course,
  place,
  list,
  fromFragile,
  examId,
  asKey,
}: StudyOrigin & {
  // The screen's key, where nothing is left to continue with.
  readonly asKey: boolean;
}) => {
  const variant = asKey ? 'primary' : 'quiet';
  if (examId !== undefined) {
    return (
      <ActionLink
        enter={asKey}
        params={{ courseId: course.id, examId }}
        to="/courses/$courseId/exams/$examId"
        variant={variant}
      >
        Zurück zum Test
      </ActionLink>
    );
  }
  if (place !== undefined) {
    return (
      <PlacePageLink
        courseId={course.id}
        enter={asKey}
        filter={list.filter}
        selection={place.selection}
        variant={variant}
      >
        Neue Auswahl treffen
      </PlacePageLink>
    );
  }
  if (fromFragile) {
    return (
      <ActionLink enter={asKey} to="/" variant={variant}>
        Zurück zur Übersicht
      </ActionLink>
    );
  }
  return isListCourse(course.kind) ? (
    <ActionLink
      enter={asKey}
      params={{ courseId: course.id }}
      search={{ filter: list.filter }}
      to="/courses/$courseId"
      variant={variant}
    >
      Neue Auswahl treffen
    </ActionLink>
  ) : (
    <ActionLink
      enter={asKey}
      params={{ courseId: course.id }}
      search={{ filter: list.filter ?? 'all', place: list.place }}
      to="/courses/$courseId/vocabulary"
      variant={variant}
    >
      Neue Auswahl treffen
    </ActionLink>
  );
};

const StudyBackControl = ({
  course,
  place,
  list,
  fromFragile,
  examId,
}: StudyOrigin) => {
  if (examId !== undefined) {
    return (
      <BackLink
        params={{ courseId: course.id, examId }}
        to="/courses/$courseId/exams/$examId"
      >
        Test
      </BackLink>
    );
  }
  if (place !== undefined) {
    return (
      <PlaceBackLink
        courseId={course.id}
        filter={list.filter}
        selection={place.selection}
      >
        {place.name}
      </PlaceBackLink>
    );
  }
  if (fromFragile) {
    return <BackLink to="/">Übersicht</BackLink>;
  }
  return isListCourse(course.kind) ? (
    <BackLink
      params={{ courseId: course.id }}
      search={{ filter: list.filter }}
      to="/courses/$courseId"
    >
      {course.name}
    </BackLink>
  ) : (
    <BackLink
      params={{ courseId: course.id }}
      search={{ filter: list.filter ?? 'all', place: list.place }}
      to="/courses/$courseId/vocabulary"
    >
      Vokabelliste
    </BackLink>
  );
};

// Learning the selection first, without losing where it came from.
const StudyLearnLink = ({ primary }: { readonly primary: boolean }) => (
  <ActionLink
    enter={primary}
    from="/courses/$courseId/study"
    search={studySearch('learn')}
    to="/courses/$courseId/study"
    variant={primary ? 'primary' : 'quiet'}
  >
    Auswahl kennenlernen
  </ActionLink>
);

type StudyPracticeStartProps = {
  readonly course: StudyCourse;
  readonly availableDirections: ReadonlyArray<AnswerDirection>;
  readonly ready: ReadonlyArray<{ readonly direction: AnswerDirection }>;
  readonly unlearned: number;
  // The way back to where the selection was made, as the screen's key.
  readonly selectionControl: ReactNode;
};

const StudyPracticeStart = ({
  course,
  availableDirections,
  ready,
  unlearned,
  selectionControl,
}: StudyPracticeStartProps) => {
  const navigating = useRouterState({ select: (state) => state.isLoading });
  if (ready.length === 0) {
    return unlearned > 0 ? (
      <RoundNotice
        actions={<StudyLearnLink primary={true} />}
        title="Noch nichts kennengelernt"
      >
        <p>
          Abgefragt wird nur, was du schon kennengelernt oder übersprungen hast.
        </p>
      </RoundNotice>
    ) : (
      <RoundNotice
        actions={selectionControl}
        title={`Keine ${courseNouns(course).plural} in dieser Auswahl`}
      />
    );
  }
  return (
    <SessionStart
      itemNoun={{ singular: 'Karte', plural: 'Karten' }}
      notes={
        <>
          {unlearned > 0 ? (
            <UnlearnedNotice
              learnAction={<StudyLearnLink primary={false} />}
              unlearned={unlearned}
            />
          ) : null}
          <StudyScheduleNote />
        </>
      }
      options={sessionOptions(availableDirections, course, [
        ...answerDirections.map((candidate) => ({
          direction: candidate,
          ready: ready.filter((item) => item.direction === candidate).length,
        })),
        { direction: 'both', ready: ready.length },
      ])}
      preferenceKey={`${course.id}:study`}
      renderStartAction={(option, rememberDirection) => (
        <ActionLink
          aria-busy={navigating}
          enter={true}
          from="/courses/$courseId/study"
          onClick={rememberDirection}
          search={studySearch('practice', option.value)}
          to="/courses/$courseId/study"
        >
          {navigating
            ? 'Wird vorbereitet …'
            : `${countNoun(option.cards, 'Karte', 'Karten')} starten`}
        </ActionLink>
      )}
    />
  );
};

// A test's synonym and antonym cards are asked once their word is learned.
// When the course learns none of the translation directions the test asks,
// its words are learned in one the test doesn't ask, and the screen says why.
const UnaskedDirectionsNote = () => (
  <Callout className="mb-6 max-w-[44em]" tone="neutral">
    <p>
      Synonyme und Gegenteile fragt Wordhold erst ab, wenn du ihr Wort
      kennengelernt hast. Weil dieser Test keine Übersetzungsrichtung abfragt,
      die du gerade lernst, lernst du die Wörter hier in einer Richtung kennen,
      die der Test selbst nicht abfragt.
    </p>
  </Callout>
);

const StudyScreen = () => {
  const {
    availableDirections,
    course,
    direction,
    learningPass,
    learnsUnaskedDirections,
    mode,
    place,
    preview,
    selection,
    session,
    unlearned,
  } = Route.useLoaderData();
  const search = Route.useSearch();
  const fromFragile = search.from === 'fragile';
  const origin = {
    course,
    place,
    list: { filter: search.filter, place: search.place },
    fromFragile,
    examId: search.exam,
  };
  const nouns = courseNouns(course);
  // Entries picked by hand are a selection of their own, even when they
  // were picked on a book's or unit's page.
  let titleSubject = 'Auswahl';
  if (search.exam !== undefined) {
    titleSubject = 'Test';
  } else if (fromFragile) {
    titleSubject = 'Wackelkandidaten';
  } else if (
    place !== undefined &&
    selection !== null &&
    !('selectionId' in selection)
  ) {
    titleSubject = place.name;
  }
  const title = `${titleSubject} · ${mode === 'learn' ? 'Kennenlernen' : 'Üben'}`;
  let content: ReactNode;
  if (selection === null) {
    content = (
      <RoundNotice
        actions={<StudySelectionControl {...origin} asKey={true} />}
        title="Noch nichts ausgewählt"
      >
        <p>
          {isListCourse(course.kind)
            ? `Wähle zuerst mindestens einen ${nouns.singular} aus.`
            : 'Wähle zuerst mindestens eine Vokabel, ein Buch oder eine Einheit aus.'}
        </p>
      </RoundNotice>
    );
  } else if (mode === 'learn') {
    content = (
      <>
        {learnsUnaskedDirections ? <UnaskedDirectionsNote /> : null}
        <StudyLearning
          courseId={course.id}
          direction={direction}
          pass={learningPass}
          subject={course}
        />
      </>
    );
  } else if (session === null) {
    content = (
      <StudyPracticeStart
        availableDirections={availableDirections}
        course={course}
        ready={preview.items}
        selectionControl={<StudySelectionControl {...origin} asKey={true} />}
        unlearned={unlearned}
      />
    );
  } else {
    content = (
      <SessionRunner
        empty={{
          title: `Keine ${nouns.plural} in dieser Auswahl`,
          text: null,
          done: false,
        }}
        key={direction}
        mode="drill"
        prepareExamples={prepareVocabularyExamples}
        preparePitfalls={prepareSpellingPitfalls}
        renderBackControl={(key) => (
          <StudySelectionControl {...origin} asKey={key} />
        )}
        session={session}
        subject={course}
        submit={({ data }) =>
          submitAnswer({ data: { ...data, examId: search.exam } })
        }
      />
    );
  }

  return (
    <FocusLayout exit={<StudyBackControl {...origin} />} title={title}>
      {content}
    </FocusLayout>
  );
};

export const Route = createFileRoute('/courses/$courseId/study')({
  onError: notFoundOnMissingRecord,
  staticData: focusShell,
  validateSearch: parseStudyRouteSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) => loadStudyData(params.courseId, deps),
  component: StudyScreen,
});
