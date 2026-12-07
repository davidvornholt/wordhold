import { useRef, useState } from 'react';
import type { LearnItem } from '../src/features/learning/schemas/learning-models';
import type { MetWord } from '../src/features/learning/services/met-words';
import { LearnDone } from '../src/features/learning/ui/learn-done';
import { LearnPass } from '../src/features/learning/ui/learn-pass';
import { directionOptions } from '../src/features/practice/services/session-options';
import { SessionStart } from '../src/features/practice/ui/session-start';
import { courseNouns } from '../src/shared/directions';
import {
  type PrepareExamples,
  withoutExamples,
} from '../src/shared/examples/example-model';
import { countNoun } from '../src/shared/format/count';
import { withoutPitfalls } from '../src/shared/pitfalls/pitfall-model';
import { sessionSectionSize } from '../src/shared/session/section-policy';
import { Button } from '../src/shared/ui/button';
import { FocusLayout } from '../src/shared/ui/focus-layout';
import { englishSubject } from './course-fixture-data';
import { DeferredExampleControls } from './deferred-example-controls';
import {
  type DeferredExamples,
  makeDeferredExamples,
} from './deferred-examples';
import { fixtureBackControl, fixtureKey } from './fixture-controls';
import { navigateToFixture } from './fixture-state';
import {
  adolescentLearnItem,
  pitfallsRequested,
  prepareAdolescentPitfalls,
} from './pitfall-fixture-data';

const items: ReadonlyArray<LearnItem> = [
  {
    cardId: '00000000-0000-0000-0000-000000000011',
    direction: 'to_target',
    entryId: '00000000-0000-0000-0000-000000000001',
    targetText: 'memory',
    nativeText: 'die Erinnerung',
    hasAudio: false,
    example: {
      targetText: 'This memory still makes me smile.',
      nativeText: 'Diese Erinnerung bringt mich noch immer zum Lächeln.',
      source: 'textbook',
      hasAudio: false,
    },
    textbookAnswers: ['memory'],
    keyPoints: null,
    spellingPitfalls: null,
  },
  {
    cardId: '00000000-0000-0000-0000-000000000012',
    direction: 'to_target',
    entryId: '00000000-0000-0000-0000-000000000002',
    targetText: 'holiday',
    nativeText: 'die Ferien',
    hasAudio: false,
    example: {
      targetText: 'We spend the holidays by the sea.',
      nativeText: 'Wir verbringen die Ferien am Meer.',
      source: 'textbook',
      hasAudio: false,
    },
    textbookAnswers: ['holiday'],
    keyPoints: null,
    spellingPitfalls: null,
  },
  {
    cardId: '00000000-0000-0000-0000-000000000013',
    direction: 'to_native',
    entryId: '00000000-0000-0000-0000-000000000003',
    targetText: 'to look (at)',
    nativeText: 'ansehen',
    hasAudio: false,
    example: {
      targetText: 'I look at the map before we leave.',
      nativeText: 'Ich sehe mir die Karte an, bevor wir losfahren.',
      source: 'generated',
      hasAudio: false,
    },
    textbookAnswers: ['to look (at)'],
    keyPoints: null,
    spellingPitfalls: null,
  },
];

const backControl = fixtureBackControl('Unit 3 – Holidays', 'unit');

const completionControls = (
  direction: LearnItem['direction'],
  chooseDirection: (direction: LearnItem['direction']) => void,
) => (
  <>
    {fixtureKey('Jetzt üben', 'practice')}
    {direction === 'to_target' ? (
      <Button onClick={() => chooseDirection('to_native')} variant="quiet">
        1 Vokabel kennenlernen · Englisch → Deutsch
      </Button>
    ) : null}
  </>
);

export const LearnFixture = ({
  failFirst = false,
  direction = 'to_target',
  withAudio = false,
}: {
  failFirst?: boolean;
  direction?: LearnItem['direction'];
  withAudio?: boolean;
}) => {
  const [activeDirection, setActiveDirection] = useState(direction);
  const [introduced, setIntroduced] = useState<ReadonlyArray<string>>([]);
  const [attempts, setAttempts] = useState(0);
  // With pitfalls=true, a word whose pitfall is prepared once the pass opens.
  const withPitfall = pitfallsRequested();
  const passItems = withPitfall
    ? [adolescentLearnItem]
    : items
        .filter((item) => item.direction === activeDirection)
        .map((item, index) =>
          index === 0 && withAudio
            ? {
                ...item,
                hasAudio: true,
                example:
                  item.example === null
                    ? null
                    : { ...item.example, hasAudio: true },
              }
            : item,
        );
  return (
    <FocusLayout exit={backControl} title="Unit 3: Holidays · Kennenlernen">
      <LearnPass
        completionControls={completionControls(
          activeDirection,
          setActiveDirection,
        )}
        directionLabel={
          activeDirection === 'to_target'
            ? 'Deutsch → Englisch'
            : 'Englisch → Deutsch'
        }
        items={passItems}
        key={activeDirection}
        onIntroduce={(item) => {
          const attempt = attempts + 1;
          setAttempts(attempt);
          if (failFirst && attempt === 1) {
            return Promise.reject(new Error('Fixture persistence failure'));
          }
          setIntroduced((current) => [...current, item.cardId]);
          return Promise.resolve();
        }}
        prepareExamples={withoutExamples}
        preparePitfalls={
          withPitfall ? prepareAdolescentPitfalls : withoutPitfalls
        }
        subject={englishSubject}
      />
      <output aria-label="Introduced directions" className="sr-only">
        {introduced.length}
      </output>
      <output aria-label="Introduction attempts" className="sr-only">
        {attempts}
      </output>
    </FocusLayout>
  );
};

// The pass opens before any example is known, as it does for words met for
// the first time. The first word has audio for itself and its sentence.
const deferredItems: ReadonlyArray<LearnItem> = items
  .filter((item) => item.direction === 'to_target')
  .map((item, index) => ({ ...item, hasAudio: index === 0, example: null }));

const deferredExamples = items.map((item, index) => ({
  entryId: item.entryId,
  example:
    item.example === null ? null : { ...item.example, hasAudio: index === 0 },
}));

// Each example is ready only once the controls release it. With
// failed-example=true, preparing fails instead.
export const LearnDeferredFixture = () => {
  const failed =
    new URLSearchParams(globalThis.location.search).get('failed-example') ===
    'true';
  const deferredRef = useRef<DeferredExamples | null>(null);
  const [showPass, setShowPass] = useState(true);
  const prepareExamples: PrepareExamples = () => {
    if (failed) {
      return Promise.reject(new Error('Fixture example failure'));
    }
    const pending = makeDeferredExamples();
    deferredRef.current = pending;
    return pending.promise;
  };
  return (
    <FocusLayout exit={backControl} title="Unit 3: Holidays · Kennenlernen">
      {showPass ? (
        <LearnPass
          completionControls={fixtureKey('Jetzt üben', 'practice')}
          directionLabel="Deutsch → Englisch"
          items={deferredItems}
          onIntroduce={() => Promise.resolve()}
          prepareExamples={prepareExamples}
          preparePitfalls={withoutPitfalls}
          subject={englishSubject}
        />
      ) : null}
      <DeferredExampleControls
        onHide={() => setShowPass(false)}
        onResolve={() => deferredRef.current?.resolve(deferredExamples)}
      />
    </FocusLayout>
  );
};

export const LearnStartFixture = () => (
  <FocusLayout exit={backControl} title="Unit 3: Holidays · Kennenlernen">
    <SessionStart
      itemNoun={{ singular: 'Vokabel', plural: 'Vokabeln' }}
      options={directionOptions(['to_target', 'to_native'], englishSubject, [
        { direction: 'to_target', ready: 2 },
        { direction: 'to_native', ready: 1 },
      ])}
      preferenceKey="english-a2:learn"
      renderStartAction={(option, rememberDirection) => (
        <Button
          enter={true}
          onClick={() => {
            rememberDirection();
            navigateToFixture(
              option.value === 'to_native' ? 'learn-native' : 'learn',
            );
          }}
        >
          {countNoun(option.cards, 'Vokabel', 'Vokabeln')} kennenlernen
        </Button>
      )}
    />
  </FocusLayout>
);

// The words a finished pass has met, as the ending sets them up.
const metWords: ReadonlyArray<MetWord> = [
  { text: 'memory', meaning: 'die Erinnerung' },
  { text: 'holiday', meaning: 'die Ferien' },
  { text: 'to look (at)', meaning: 'ansehen' },
  { text: 'journey', meaning: 'die Reise' },
  { text: 'luggage', meaning: 'das Gepäck' },
  { text: 'to book', meaning: 'buchen' },
  { text: 'departure', meaning: 'die Abfahrt' },
  { text: 'delay', meaning: 'die Verspätung' },
  { text: 'accommodation', meaning: 'die Unterkunft' },
  { text: 'to explore', meaning: 'erkunden' },
  { text: 'sightseeing', meaning: 'die Besichtigung' },
  { text: 'abroad', meaning: 'im Ausland' },
  { text: 'customs', meaning: 'der Zoll' },
  { text: 'to arrive', meaning: 'ankommen' },
  { text: 'timetable', meaning: 'der Fahrplan' },
  { text: 'passenger', meaning: 'der Fahrgast' },
  { text: 'souvenir', meaning: 'das Andenken' },
  { text: 'beach', meaning: 'der Strand' },
  { text: 'to relax', meaning: 'sich entspannen' },
  { text: 'crowded', meaning: 'überfüllt' },
].map((word, position) => ({
  ...word,
  entryId: `met-${position}`,
  language: 'en' as const,
}));

export const LearnDoneFixture = () => (
  <FocusLayout exit={backControl} title="Unit 3: Holidays · Kennenlernen">
    <LearnDone
      controls={fixtureKey('Jetzt üben', 'practice')}
      directionLabel="Deutsch → Englisch"
      learned={2}
      nouns={courseNouns(englishSubject)}
      words={metWords.slice(0, 2)}
    />
  </FocusLayout>
);

export const LearnSectionDoneFixture = () => {
  const [continuations, setContinuations] = useState(0);
  return (
    <FocusLayout exit={backControl} title="Unit 3: Holidays · Kennenlernen">
      <LearnDone
        controls={
          <>
            {fixtureKey('Jetzt üben', 'practice')}
            <Button
              onClick={() => setContinuations((current) => current + 1)}
              className="text-left"
              variant="quiet"
            >
              Weitere {sessionSectionSize} Vokabeln kennenlernen
            </Button>
          </>
        }
        directionLabel="Deutsch → Englisch"
        learned={sessionSectionSize}
        nouns={courseNouns(englishSubject)}
        words={metWords.slice(0, sessionSectionSize)}
      />
      <output aria-label="Continued learning sections" className="sr-only">
        {continuations}
      </output>
    </FocusLayout>
  );
};
