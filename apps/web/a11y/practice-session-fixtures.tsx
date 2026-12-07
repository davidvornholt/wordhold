import type { ReviewMode } from '@wordhold/db/schema/practice';
import { useRef, useState } from 'react';
import type { PracticeSession } from '../src/features/practice/schemas/practice-models';
import { SessionRunner } from '../src/features/practice/ui/session-runner';
import type { CourseSubject } from '../src/shared/directions';
import { withoutPitfalls } from '../src/shared/pitfalls/pitfall-model';
import { FocusLayout } from '../src/shared/ui/focus-layout';
import { englishSubject } from './course-fixture-data';
import { DeferredExampleControls } from './deferred-example-controls';
import {
  type DeferredExamples,
  makeDeferredExamples,
} from './deferred-examples';
import { fixtureBackControl, fixtureSummaryBack } from './fixture-controls';
import { gradeFixtureAnswer } from './practice-session-grade';

type FixtureCard = PracticeSession['items'][number];

const card = (index: number, target: string, native: string): FixtureCard => ({
  cardId: `0000000-0000-0000-0000-00000000000${index}`,
  revision: 0,
  direction: 'to_target' as const,
  entryId: `0000000-0000-0000-0000-00000000010${index}`,
  targetText: target,
  nativeText: native,
  relatedWords: [],
  hasAudio: false,
  entryKnown: false,
  example: null,
  prompt: native,
  spellingPitfalls: null,
});

const items = [
  card(1, 'memory', 'Erinnerung'),
  card(2, 'holiday', 'Ferien'),
] as const;

const audioItems = [
  {
    ...items[0],
    hasAudio: true,
    example: {
      targetText: 'This memory still makes me smile.',
      nativeText: 'Diese Erinnerung bringt mich immer noch zum Lächeln.',
      source: 'textbook' as const,
      hasAudio: true,
    },
  },
  items[1],
  card(4, 'journey', 'Reise'),
] as const;

// Longer than a phone's answer line is wide.
const phraseItem = card(
  5,
  'to take something into consideration',
  'etwas berücksichtigen',
);

type PracticeSessionFixtureProps = {
  readonly sessionItems?: ReadonlyArray<FixtureCard>;
  readonly mode?: ReviewMode;
  readonly subject?: CourseSubject;
  readonly title?: string;
};

export const PracticeSessionFixture = ({
  sessionItems,
  mode = 'scheduled',
  subject = englishSubject,
  title = 'English A2 · Üben',
}: PracticeSessionFixtureProps) => {
  const fixtureSearch = new URLSearchParams(globalThis.location.search);
  const lateExample = fixtureSearch.get('late-example') === 'true';
  const deferredExample = fixtureSearch.get('deferred-example') === 'true';
  // How long the server takes to answer, in milliseconds.
  const latency = Number(fixtureSearch.get('latency') ?? '0');
  const afterLatency = <Value,>(value: Value): Promise<Value> =>
    new Promise((resolve) => {
      globalThis.setTimeout(() => resolve(value), latency);
    });
  const deferredRef = useRef<DeferredExamples | null>(null);
  const [showSession, setShowSession] = useState(true);
  // Answers to ask for in place of the fixture's own, separated by "|".
  const asked = fixtureSearch.get('words');
  let activeItems: ReadonlyArray<FixtureCard> = sessionItems ?? items;
  if (sessionItems === undefined && asked !== null) {
    activeItems = asked
      .split('|')
      .map((word, index) => card(index + 1, word, `Wort ${index + 1}`));
  } else if (sessionItems === undefined && (lateExample || deferredExample)) {
    activeItems = [{ ...audioItems[0], example: null }];
  } else if (
    sessionItems === undefined &&
    fixtureSearch.get('audio') === 'true'
  ) {
    activeItems = audioItems;
  } else if (
    sessionItems === undefined &&
    fixtureSearch.get('phrase') === 'true'
  ) {
    activeItems = [phraseItem];
  }
  const session: PracticeSession = {
    items: activeItems,
    available: {
      due: activeItems.length,
      firstReviews: 0,
      ready: activeItems.length,
      nextDueAt: null,
    },
  };
  const preparedExamples = (entryIds: ReadonlyArray<string>) =>
    entryIds.map((entryId) => ({
      entryId,
      example:
        (lateExample || deferredExample ? audioItems : activeItems).find(
          (item) => item.entryId === entryId,
        )?.example ?? null,
    }));
  const prepareExamples = ({ data }: { readonly data: Array<string> }) => {
    const prepared = preparedExamples(data);
    if (!deferredExample) {
      return Promise.resolve(prepared);
    }
    const pending = makeDeferredExamples();
    deferredRef.current = pending;
    return pending.promise;
  };
  return (
    <FocusLayout
      exit={fixtureBackControl('Übersicht', 'dashboard')}
      title={title}
    >
      {showSession ? (
        <SessionRunner
          empty={{ title: 'Für jetzt geschafft', text: null, done: true }}
          mode={mode}
          prepareExamples={prepareExamples}
          preparePitfalls={withoutPitfalls}
          renderBackControl={fixtureSummaryBack(
            'Zurück zur Übersicht',
            'dashboard',
          )}
          session={session}
          submit={async (input) =>
            afterLatency(await gradeFixtureAnswer(activeItems, input))
          }
          subject={subject}
        />
      ) : null}
      {deferredExample ? (
        <DeferredExampleControls
          onHide={() => setShowSession(false)}
          onResolve={() =>
            deferredRef.current?.resolve(
              preparedExamples(activeItems.map((item) => item.entryId)),
            )
          }
        />
      ) : null}
    </FocusLayout>
  );
};

export const FutureStudySessionFixture = () => (
  <PracticeSessionFixture
    mode="drill"
    sessionItems={[items[0]]}
    title="Unit 3: Holidays · Üben"
  />
);

export const FrenchPracticeFixture = () => (
  <PracticeSessionFixture
    sessionItems={[card(3, 'le garçon', 'der Junge')]}
    subject={{ kind: 'language', targetLanguage: 'fr' }}
    title="Français · Üben"
  />
);
