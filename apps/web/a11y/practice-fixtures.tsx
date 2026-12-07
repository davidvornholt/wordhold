import { useId, useRef, useState } from 'react';
import type { SubmitResult } from '../src/features/practice/schemas/practice-models';
import type { SubmitPayloadData } from '../src/features/practice/schemas/submission-schema';
import { recordPractised } from '../src/features/practice/services/practised-words';
import {
  advanceQueue,
  createSessionQueue,
} from '../src/features/practice/services/session-queue';
import { RetypeLine } from '../src/features/practice/ui/answer-entry';
import { CardAside } from '../src/features/practice/ui/card-aside';
import { CardPractice } from '../src/features/practice/ui/card-practice';
import { FeedbackPanel } from '../src/features/practice/ui/feedback-panel';
import { SessionSummary } from '../src/features/practice/ui/session-summary';
import { withoutExamples } from '../src/shared/examples/example-model';
import { ActionBar } from '../src/shared/ui/action-bar';
import type { AnswerFieldElement } from '../src/shared/ui/answer-field';
import { Button } from '../src/shared/ui/button';
import { CardRail } from '../src/shared/ui/card-rail';
import { FocusLayout } from '../src/shared/ui/focus-layout';
import { WordCard } from '../src/shared/ui/word-card';
import { englishSubject } from './course-fixture-data';
import {
  fixtureBackControl,
  fixtureKey,
  fixtureSummaryBack,
} from './fixture-controls';
import { navigateToFixture } from './fixture-state';
import {
  adolescentPracticeItem,
  pitfallsRequested,
} from './pitfall-fixture-data';

const justDueAt = new Date();

const item = {
  cardId: '00000000-0000-0000-0000-000000000001',
  revision: 0,
  direction: 'to_target' as const,
  entryId: '00000000-0000-0000-0000-000000000002',
  targetText: 'memory',
  nativeText: 'Erinnerung',
  relatedWords: [],
  hasAudio: false,
  entryKnown: false,
  example: {
    targetText: 'This memory still makes me smile.',
    nativeText: 'Diese Erinnerung bringt mich noch immer zum Lächeln.',
    source: 'textbook' as const,
    hasAudio: true,
  },
  prompt: 'Erinnerung',
  spellingPitfalls: null,
};

const result: SubmitResult = {
  graded: true,
  correct: false,
  stored: false,
  expectedAnswer: 'memory',
  explanation: 'Das bedeutet etwas anderes.',
  acceptedAsAlternative: false,
  keyPoints: null,
  assessmentId: '00000000-0000-0000-0000-000000000003',
};

const backControl = fixtureBackControl('Übersicht', 'dashboard');
// The summary opens on its own here, so no word rises from a shelf.
const noShelf = new Map<string, never>();
const prepareExamples = ({ data }: { readonly data: Array<string> }) =>
  Promise.resolve(data.map((entryId) => ({ entryId, example: item.example })));

// With pitfalls=true, the card asks a word with a spelling pitfall and stays
// to show the feedback of a right answer.
export const PracticeFixture = () => {
  const withPitfall = pitfallsRequested();
  return (
    <FocusLayout exit={backControl} title="English A2 · Üben">
      <CardRail
        description="0 von 1 Karte bearbeitet"
        done={0}
        label={null}
        total={1}
      />
      <CardPractice
        item={withPitfall ? adolescentPracticeItem : item}
        mode="scheduled"
        onNext={() => undefined}
        prepareExamples={withPitfall ? withoutExamples : prepareExamples}
        repeated={!withPitfall}
        submit={() => {
          if (withPitfall) {
            return Promise.resolve(adolescentResult);
          }
          navigateToFixture('practice-feedback');
          return Promise.resolve(result);
        }}
        subject={englishSubject}
      />
    </FocusLayout>
  );
};

// Tomorrow morning, so the schedule note reads the same on every render.
const nextReviewHour = 9;
const nextReviewAt = new Date();
nextReviewAt.setDate(nextReviewAt.getDate() + 1);
nextReviewAt.setHours(nextReviewHour, 0, 0, 0);

// A correct answer that differs from the book: the judge accepts it and
// notes the difference worth knowing.
const alternativeResult: SubmitResult = {
  graded: true,
  correct: true,
  stored: true,
  revision: 1,
  rating: 3,
  expectedAnswer: 'memory',
  explanation:
    "'recollection' klingt gehobener; im Alltag sagt man meist 'memory'.",
  acceptedAsAlternative: true,
  keyPoints: null,
  schedule: { advanced: true, state: 'review', dueAt: nextReviewAt },
  entryKnown: false,
};

const adolescentResult: SubmitResult = {
  graded: true,
  correct: true,
  stored: true,
  revision: 1,
  rating: 3,
  expectedAnswer: 'adolescent',
  explanation: null,
  acceptedAsAlternative: false,
  keyPoints: null,
  schedule: { advanced: true, state: 'review', dueAt: nextReviewAt },
  entryKnown: false,
};

type PracticeFeedbackFixtureProps = {
  readonly alternative: boolean;
};

export const PracticeFeedbackFixture = ({
  alternative,
}: PracticeFeedbackFixtureProps) => {
  const promptId = useId();
  const feedbackId = useId();
  const retypeRef = useRef<AnswerFieldElement>(null);
  const [typed, setTyped] = useState('');
  const shown = alternative ? alternativeResult : result;
  const answer = alternative ? 'recollection' : 'wrong';
  return (
    <FocusLayout exit={backControl} title="English A2 · Üben">
      <WordCard
        actions={
          <ActionBar
            primary={
              <Button
                enter={true}
                onClick={() => navigateToFixture('practice-empty')}
              >
                Weiter
              </Button>
            }
            secondary={null}
          />
        }
        aside={
          <CardAside
            example={{
              example: item.example,
              kind: 'language',
              preparing: false,
              sentence: null,
              targetLanguage: 'en',
            }}
            notes={{
              answerLanguage: 'en',
              busy: false,
              id: `${feedbackId}-notes`,
              missed: alternative ? null : { message: null },
              result: shown,
              spellingPitfalls: null,
              submittedAnswer: answer,
            }}
          />
        }
        instruction="Übersetze auf Englisch"
        word={item.prompt}
        wordId={promptId}
        wordLang={undefined}
      >
        <FeedbackPanel
          answerLanguage="en"
          busy={false}
          dictated={false}
          id={feedbackId}
          kind="language"
          repeated={false}
          result={shown}
          retype={
            alternative ? null : (
              <RetypeLine
                attempt="wrong"
                busy={false}
                hintId={`${promptId}-retype-hint`}
                inputRef={retypeRef}
                kind="language"
                promptId={promptId}
                retype={{
                  template: 'memory',
                  templateLanguage: 'en',
                  typed,
                  missedMessage: null,
                  onTypedChange: setTyped,
                }}
                showSource={true}
              />
            )
          }
          retypeMessage={null}
          skipped={false}
          submittedAnswer={answer}
          word={null}
        />
      </WordCard>
    </FocusLayout>
  );
};

export const PracticeEmptyFixture = () => (
  <FocusLayout exit={backControl} title="English A2 · Üben">
    <SessionSummary
      empty={{ title: 'Für jetzt geschafft', text: null, done: true }}
      queue={createSessionQueue([])}
      remainingReady={0}
      renderBackControl={fixtureSummaryBack(
        'Zurück zur Übersicht',
        'dashboard',
      )}
      risingFrom={noShelf}
      words={[]}
    />
  </FocusLayout>
);

type PracticeOneCardSummaryFixtureProps = {
  readonly ungraded: boolean;
};

export const PracticeOneCardSummaryFixture = ({
  ungraded,
}: PracticeOneCardSummaryFixtureProps) => {
  const correctResult: SubmitResult = {
    graded: true,
    correct: true,
    stored: true,
    revision: 1,
    rating: 3,
    expectedAnswer: 'memory',
    explanation: null,
    acceptedAsAlternative: false,
    keyPoints: null,
    schedule: {
      advanced: true,
      state: 'review',
      dueAt: justDueAt,
    },
    entryKnown: true,
  };
  const unavailable: SubmitResult = {
    graded: false,
    expectedAnswer: 'memory',
    message: 'Der KI-Prüfer ist gerade nicht erreichbar.',
  };
  const queue = advanceQueue(
    createSessionQueue([item]),
    item,
    ungraded ? unavailable : correctResult,
  );
  return (
    <FocusLayout exit={backControl} title="English A2 · Üben">
      <SessionSummary
        continueControl={fixtureKey('Weiter üben', 'practice')}
        empty={{ title: 'Für jetzt geschafft', text: null, done: true }}
        queue={queue}
        remainingReady={0}
        renderBackControl={fixtureSummaryBack(
          'Zurück zur Übersicht',
          'dashboard',
        )}
        risingFrom={noShelf}
        words={recordPractised([], {
          card: item,
          kind: 'language',
          language: 'en',
          result: ungraded ? unavailable : correctResult,
        })}
      />
    </FocusLayout>
  );
};

type DeferredResult = {
  readonly promise: Promise<SubmitResult>;
  readonly resolve: (value: SubmitResult) => void;
  readonly reject: (cause: unknown) => void;
};

const makeDeferred = (): DeferredResult => {
  let resolve: DeferredResult['resolve'] = () => undefined;
  let reject: DeferredResult['reject'] = () => undefined;
  const promise = new Promise<SubmitResult>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
};

export const DeferredPracticeFixture = () => {
  const deferredRef = useRef<DeferredResult | null>(null);
  const [calls, setCalls] = useState(0);
  const [submittedAnswer, setSubmittedAnswer] = useState('none');
  const submit = ({ data }: { readonly data: SubmitPayloadData }) => {
    const pending = makeDeferred();
    deferredRef.current = pending;
    setCalls((count) => count + 1);
    setSubmittedAnswer(data.skipped === true ? '(übersprungen)' : data.answer);
    return pending.promise;
  };
  return (
    <FocusLayout exit={backControl} title="English A2 · Üben">
      <CardPractice
        item={{ ...item, hasAudio: true }}
        mode="scheduled"
        onNext={() => undefined}
        prepareExamples={prepareExamples}
        repeated={false}
        submit={submit}
        subject={englishSubject}
      />
      <output aria-label="Submit calls">{calls}</output>
      <output aria-label="Submitted answer">{submittedAnswer}</output>
      <fieldset className="flex flex-col items-start *:min-h-6">
        <legend>Test controls</legend>
        <button
          onClick={() => deferredRef.current?.resolve(result)}
          type="button"
        >
          Resolve submission
        </button>
        <button
          onClick={() =>
            deferredRef.current?.reject(
              new Error(
                'Diese Karte wurde bereits beantwortet. Lade die Übung neu.',
              ),
            )
          }
          type="button"
        >
          Reject submission
        </button>
        <button
          onClick={() =>
            deferredRef.current?.reject(
              // biome-ignore lint/suspicious/useErrorMessage: Start's client throws exactly this for the empty 502 Caddy sends while the app restarts.
              new Error(''),
            )
          }
          type="button"
        >
          Fail submission
        </button>
      </fieldset>
    </FocusLayout>
  );
};
