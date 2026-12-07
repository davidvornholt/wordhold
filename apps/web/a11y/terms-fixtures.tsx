import { useId, useRef, useState } from 'react';
import type { LearnItem } from '../src/features/learning/schemas/learning-models';
import { LearnPass } from '../src/features/learning/ui/learn-pass';
import type { SubmitResult } from '../src/features/practice/schemas/practice-models';
import type { SubmitPayloadData } from '../src/features/practice/schemas/submission-schema';
import { RetypeLine } from '../src/features/practice/ui/answer-entry';
import { ContinueActions } from '../src/features/practice/ui/card-actions';
import { CardPractice } from '../src/features/practice/ui/card-practice';
import { FeedbackPanel } from '../src/features/practice/ui/feedback-panel';
import { directionLabel } from '../src/shared/directions';
import { withoutExamples } from '../src/shared/examples/example-model';
import { ratings } from '../src/shared/grading/rating';
import { withoutPitfalls } from '../src/shared/pitfalls/pitfall-model';
import type { AnswerFieldElement } from '../src/shared/ui/answer-field';
import { CardRail } from '../src/shared/ui/card-rail';
import { FocusLayout } from '../src/shared/ui/focus-layout';
import { WordCard } from '../src/shared/ui/word-card';
import { termsSubject } from './course-fixture-data';
import { fixtureBackControl, fixtureKey } from './fixture-controls';
import { navigateToFixture } from './fixture-state';

const term = 'Katalysator';
// A definition keeps the lines it was written in.
const definition =
  'Ein Stoff, der die Aktivierungsenergie einer Reaktion senkt und dabei nicht verbraucht wird.\nBeispiel: Platin im Abgaskatalysator.';
const keyPoints = [
  'Ein Katalysator ist ein Stoff.',
  'Er senkt die Aktivierungsenergie einer Reaktion.',
  'Er wird bei der Reaktion nicht verbraucht.',
];

const backControl = fixtureBackControl('Chemie', 'terms-course');
const title = 'Chemie · Üben';

const learnItem: LearnItem = {
  cardId: '00000000-0000-0000-0000-000000000051',
  direction: 'to_native',
  entryId: '00000000-0000-0000-0000-000000000052',
  targetText: term,
  nativeText: definition,
  hasAudio: false,
  example: null,
  textbookAnswers: [],
  keyPoints,
  spellingPitfalls: null,
};

const practiceItem = {
  cardId: learnItem.cardId,
  revision: 0,
  direction: 'to_native' as const,
  entryId: learnItem.entryId,
  targetText: term,
  nativeText: definition,
  relatedWords: [],
  hasAudio: false,
  entryKnown: false,
  example: null,
  prompt: term,
  spellingPitfalls: null,
};

const missedPoint: SubmitResult = {
  graded: true,
  correct: false,
  stored: false,
  expectedAnswer: definition,
  explanation:
    'Du beschreibst die Wirkung richtig, aber nicht, dass der Stoff erhalten bleibt.',
  acceptedAsAlternative: false,
  keyPoints: [
    { text: keyPoints[0] ?? '', covered: true },
    { text: keyPoints[1] ?? '', covered: true },
    { text: keyPoints[2] ?? '', covered: false },
  ],
  assessmentId: '00000000-0000-0000-0000-000000000053',
};

// How long the model takes to read a definition, in milliseconds, as the
// page's address says (`latency`).
const answered = (result: SubmitResult): Promise<SubmitResult> => {
  const latency = Number(
    new URLSearchParams(globalThis.location.search).get('latency') ?? '0',
  );
  return new Promise((resolve) => {
    globalThis.setTimeout(() => resolve(result), latency);
  });
};

// The first answer misses a key point; once the definition has been copied,
// the card is stored as wrong.
const submitDefinition = ({
  data,
}: {
  readonly data: SubmitPayloadData;
}): Promise<SubmitResult> => {
  if (!('skipped' in data) && data.wrongAnswerResolution === 'defer') {
    return answered(missedPoint);
  }
  return Promise.resolve({
    graded: true,
    correct: false,
    stored: true,
    revision: data.revision + 1,
    rating: ratings.again,
    expectedAnswer: missedPoint.expectedAnswer,
    explanation: null,
    acceptedAsAlternative: false,
    keyPoints: missedPoint.keyPoints,
    schedule: { advanced: true, state: 'relearning', dueAt: new Date() },
    entryKnown: false,
  });
};

const submittedAnswer =
  'Ein Stoff, der die Aktivierungsenergie einer Reaktion herabsetzt.';

export const TermsLearnFixture = () => (
  <FocusLayout exit={backControl} title="Chemie · Kennenlernen">
    <LearnPass
      completionControls={fixtureKey('Jetzt üben', 'terms-practice')}
      directionLabel={directionLabel('to_native', termsSubject)}
      items={[learnItem]}
      onIntroduce={() => Promise.resolve()}
      prepareExamples={withoutExamples}
      preparePitfalls={withoutPitfalls}
      subject={termsSubject}
    />
  </FocusLayout>
);

export const TermsPracticeFixture = () => (
  <FocusLayout exit={backControl} title={title}>
    <CardRail
      description="0 von 1 Karte bearbeitet"
      done={0}
      label={null}
      total={1}
    />
    <CardPractice
      item={practiceItem}
      mode="scheduled"
      onNext={() => navigateToFixture('practice-empty')}
      prepareExamples={withoutExamples}
      repeated={false}
      subject={termsSubject}
      submit={submitDefinition}
    />
  </FocusLayout>
);

export const TermsFeedbackFixture = () => {
  const promptId = useId();
  const feedbackId = useId();
  const retypeRef = useRef<AnswerFieldElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState('');
  return (
    <FocusLayout exit={backControl} title={title}>
      <WordCard
        actions={
          <ContinueActions
            feedbackId={feedbackId}
            kind="terms"
            nextButtonRef={nextButtonRef}
            onOverrule={() => undefined}
            overrulable={true}
            retypeMissing={typed.trim() === ''}
            saving={null}
          />
        }
        instruction="Erkläre den Begriff"
        word={term}
        wordId={promptId}
        wordLang="de"
      >
        <FeedbackPanel
          answerLanguage="de"
          busy={false}
          dictated={false}
          id={feedbackId}
          kind="terms"
          repeated={false}
          result={missedPoint}
          retype={
            <RetypeLine
              attempt={submittedAnswer}
              busy={false}
              hintId={`${promptId}-retype-hint`}
              inputRef={retypeRef}
              kind="terms"
              promptId={promptId}
              retype={{
                template: definition,
                templateLanguage: 'de',
                typed,
                missedMessage: null,
                onTypedChange: setTyped,
              }}
              showSource={true}
            />
          }
          retypeMessage={null}
          skipped={false}
          spellingPitfalls={null}
          submittedAnswer={submittedAnswer}
          word={null}
        />
      </WordCard>
    </FocusLayout>
  );
};
