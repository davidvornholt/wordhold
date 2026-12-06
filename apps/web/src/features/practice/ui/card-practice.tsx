import { type ReactNode, useId, useRef } from 'react';
import {
  type CourseSubject,
  isListCourse,
  isRelationDirection,
} from '../../../shared/directions';
import { germanLabels } from '../../../shared/languages';
import { sinkWord } from '../../../shared/letters/sink';
import { shownPitfalls } from '../../../shared/pitfalls/pitfall-model';
import { foreignPromptLanguage } from '../../../shared/practice/card-texts';
import { useFall } from '../../../shared/ui/fall-context';
import { RelationQuestion } from '../../../shared/ui/relation-question';
import { WordCard } from '../../../shared/ui/word-card';
import { AnswerEntry, RetypeLine } from './answer-entry';
import { CheckActions, ContinueActions } from './card-actions';
import { FeedbackExample, FeedbackPanel } from './feedback-panel';
import { SubmissionNotice } from './submission-notice';
import { type PracticeCardInput, usePracticeCard } from './use-practice-card';

type SessionItem = PracticeCardInput['item'];

// "auf" takes the plain language name, so every target language declines
// correctly ("auf Französisch", "auf Latein" — never "ins Lateine"). A
// synonym or antonym is asked in the course's language, as a test does.
const practiceInstruction = (
  direction: SessionItem['direction'],
  subject: CourseSubject,
  repeated: boolean,
): ReactNode => {
  if (isRelationDirection(direction)) {
    const question = (
      <RelationQuestion
        direction={direction}
        language={subject.targetLanguage}
      />
    );
    return repeated ? <>{question} · Noch einmal</> : question;
  }
  let instruction = 'Übersetze auf Deutsch';
  if (subject.kind === 'terms') {
    instruction = 'Erkläre den Begriff';
  } else if (subject.kind === 'texts') {
    instruction = 'Schreib den Text auswendig';
  } else if (direction === 'to_target') {
    instruction = `Übersetze auf ${germanLabels[subject.targetLanguage]}`;
  }
  return repeated ? `${instruction} · Noch einmal` : instruction;
};

type CardPracticeProps = PracticeCardInput & {
  readonly repeated: boolean;
};

type Card = ReturnType<typeof usePracticeCard>;

// The card's one key and what stands beside it: checking while the answer is
// open, moving on once it is judged.
const CardActions = ({
  card,
  feedbackId,
  kind,
}: {
  readonly card: Card;
  readonly feedbackId: string;
  readonly kind: CourseSubject['kind'];
}) => {
  const { dictating, nextButtonRef, retype, skip, skipping, submission } = card;
  const { busy, resolution, result } = submission;
  if (result === null) {
    return (
      <CheckActions
        blocked={busy || dictating}
        checking={busy && !skipping}
        empty={submission.answer.trim() === ''}
        nextButtonRef={nextButtonRef}
        onSkip={skip}
        skipping={skipping}
      />
    );
  }
  return (
    <ContinueActions
      busy={busy}
      feedbackId={feedbackId}
      kind={kind}
      nextButtonRef={nextButtonRef}
      onOverrule={() => {
        submission.resolveWrongAnswer('hard').catch(() => undefined);
      }}
      overrulable={result.graded && !result.stored}
      resolution={resolution}
      retypeMissing={retype.required && retype.empty}
    />
  );
};

type JudgedProps = {
  readonly card: Card;
  readonly feedbackId: string;
  readonly item: SessionItem;
  readonly kind: CourseSubject['kind'];
  readonly promptId: string;
  readonly repeated: boolean;
  readonly result: NonNullable<Card['submission']['result']>;
};

// The judged answer, and the line a missed one is written out on.
const Judged = ({
  card,
  feedbackId,
  item,
  kind,
  promptId,
  repeated,
  result,
}: JudgedProps) => {
  const { answerLang, audio, characters, inputRef, retype, submission } = card;
  const busy = submission.busy || submission.resolution !== null;
  const attempt = submission.skipped ? '' : (submission.submittedAnswer ?? '');
  return (
    <FeedbackPanel
      answerLanguage={answerLang}
      busy={busy}
      dictated={submission.submittedDictated}
      id={feedbackId}
      kind={kind}
      repeated={repeated}
      result={result}
      retype={
        retype.field === null ? null : (
          <RetypeLine
            attempt={attempt}
            busy={submission.busy}
            characters={characters}
            hintId={`${promptId}-retype-hint`}
            inputRef={inputRef}
            kind={kind}
            promptId={promptId}
            retype={retype.field}
            showSource={kind !== 'texts' || submission.skipped}
          />
        )
      }
      retypeMessage={retype.field?.missedMessage ?? null}
      skipped={submission.skipped}
      spellingPitfalls={shownPitfalls(item)}
      submittedAnswer={submission.submittedAnswer ?? ''}
      word={audio.word}
    />
  );
};

// One card, answered and continued in one form: Enter checks the answer,
// and once judged, writes the missed one out or moves on. The one key does
// both, so the hand stays in place. As the card moves on, the word that
// stands on its line sinks behind the rule and the floor is swept.
export const CardPractice = ({ repeated, ...input }: CardPracticeProps) => {
  const { item, subject } = input;
  const { kind, targetLanguage } = subject;
  const promptId = useId();
  const feedbackId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fall = useFall();
  const card = usePracticeCard({
    ...input,
    onNext: (resolved) => {
      const stood =
        formRef.current?.querySelector<HTMLElement>('[data-answer-word]');
      if (stood) {
        sinkWord(stood);
      }
      fall?.clear();
      input.onNext(resolved);
    },
  });
  const { submission } = card;
  const { result, busy, resolution } = submission;
  const checking = busy && !card.skipping;

  return (
    <form aria-busy={busy} onSubmit={card.onSubmit} ref={formRef}>
      <WordCard
        actions={
          <CardActions card={card} feedbackId={feedbackId} kind={kind} />
        }
        aside={
          result?.graded ? (
            <FeedbackExample
              busy={busy || resolution !== null}
              example={card.example}
              kind={kind}
              sentence={card.audio.sentence}
              targetLanguage={targetLanguage}
            />
          ) : null
        }
        body={isListCourse(kind) ? 'page' : 'line'}
        instruction={practiceInstruction(item.direction, subject, repeated)}
        word={item.prompt}
        wordId={promptId}
        wordLang={foreignPromptLanguage(item.direction, targetLanguage)}
      >
        {result === null ? (
          <AnswerEntry
            answerLanguage={card.answerLang}
            busy={busy}
            characters={card.characters}
            checking={checking}
            dictation={card.dictation}
            inputRef={card.inputRef}
            kind={kind}
            onAnswerChange={submission.setAnswer}
            otherWording={submission.otherWording}
            promptId={promptId}
            value={submission.submittedAnswer ?? submission.answer}
          />
        ) : (
          <Judged
            card={card}
            feedbackId={feedbackId}
            item={item}
            kind={kind}
            promptId={promptId}
            repeated={repeated}
            result={result}
          />
        )}
        <SubmissionNotice
          error={submission.error}
          reconnecting={submission.reconnecting}
        />
      </WordCard>
    </form>
  );
};
