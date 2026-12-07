import { type ReactNode, useId, useRef } from 'react';
import { flushSync } from 'react-dom';
import {
  type CourseSubject,
  isListCourse,
  isRelationDirection,
} from '../../../shared/directions';
import { germanLabels } from '../../../shared/languages';
import { sinkWord } from '../../../shared/letters/sink';
import { shownPitfalls } from '../../../shared/pitfalls/pitfall-model';
import { foreignPromptLanguage } from '../../../shared/practice/card-texts';
import { CharacterPalette } from '../../../shared/ui/character-palette';
import { useFall } from '../../../shared/ui/fall-context';
import { RelationQuestion } from '../../../shared/ui/relation-question';
import { useLingering } from '../../../shared/ui/use-lingering';
import { WordCard } from '../../../shared/ui/word-card';
import { AnswerEntry, RetypeLine } from './answer-entry';
import { CheckActions, ContinueActions } from './card-actions';
import { CardAside } from './card-aside';
import { FeedbackPanel } from './feedback-panel';
import { OtherWordingNotice } from './other-wording-notice';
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
// open, moving on once it is judged. They say that the card waits for the
// server only once that wait lasts (`waiting`). Until then they stay as they
// are, and the card itself refuses a second answer.
const CardActions = ({
  card,
  describedBy,
  kind,
  waiting,
}: {
  readonly card: Card;
  readonly describedBy: string;
  readonly kind: CourseSubject['kind'];
  readonly waiting: boolean;
}) => {
  const { dictating, nextButtonRef, retype, skip, skipping, submission } = card;
  const { resolution, result } = submission;
  if (result === null) {
    return (
      <CheckActions
        blocked={waiting || dictating}
        checking={waiting && !skipping}
        empty={submission.answer.trim() === ''}
        nextButtonRef={nextButtonRef}
        onSkip={skip}
        skipping={waiting && skipping}
      />
    );
  }
  return (
    <ContinueActions
      describedBy={describedBy}
      kind={kind}
      nextButtonRef={nextButtonRef}
      onOverrule={() => {
        submission.resolveWrongAnswer('hard').catch(() => undefined);
      }}
      overrulable={result.graded && !result.stored}
      retypeMissing={retype.required && retype.empty}
      saving={waiting ? resolution : null}
    />
  );
};

type JudgedProps = {
  readonly card: Card;
  readonly feedbackId: string;
  readonly kind: CourseSubject['kind'];
  readonly promptId: string;
  readonly repeated: boolean;
  readonly result: NonNullable<Card['submission']['result']>;
};

// The judged answer, and the line a missed one is written out on.
const Judged = ({
  card,
  feedbackId,
  kind,
  promptId,
  repeated,
  result,
}: JudgedProps) => {
  const { answerLang, audio, inputRef, retype, submission } = card;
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
      submittedAnswer={submission.submittedAnswer ?? ''}
      word={audio.word}
    />
  );
};

type JudgedAsideProps = {
  readonly card: Card;
  readonly item: SessionItem;
  readonly notesId: string;
  readonly result: NonNullable<Card['submission']['result']>;
  readonly subject: CourseSubject;
};

// What stands with the key once the card is judged: for a word, what there
// is to say about it beyond the verdict, and the word in a sentence.
const JudgedAside = ({
  card,
  item,
  notesId,
  result,
  subject,
}: JudgedAsideProps) => {
  const { retype, submission } = card;
  return (
    <CardAside
      example={
        result.graded
          ? {
              example: card.example,
              kind: subject.kind,
              preparing: card.examplePreparing,
              sentence: card.audio.sentence,
              targetLanguage: subject.targetLanguage,
            }
          : null
      }
      notes={
        subject.kind === 'language'
          ? {
              answerLanguage: card.answerLang,
              busy: submission.busy || submission.resolution !== null,
              id: notesId,
              missed:
                retype.field === null
                  ? null
                  : { message: retype.field.missedMessage },
              result,
              spellingPitfalls: shownPitfalls(item),
              submittedAnswer: submission.submittedAnswer ?? '',
            }
          : null
      }
    />
  );
};

type UnderKeyProps = Omit<JudgedAsideProps, 'result'>;

// What stands under the key, where it can come and go without moving the
// key: why an answer could not be checked, then what the card says about
// the answer. Before the card is judged, that is the notice of an answer in
// other words than the book's, which leaves the card open for another try.
const UnderKey = ({ card, item, notesId, subject }: UnderKeyProps) => {
  const { submission } = card;
  const { otherWording, result } = submission;
  return (
    <>
      <SubmissionNotice
        error={submission.error}
        reconnecting={submission.reconnecting}
      />
      {result === null && otherWording !== null ? (
        // A new key for each answer replays the notice's entrance.
        <OtherWordingNotice
          answerLanguage={card.answerLang}
          attempt={otherWording}
          key={otherWording.attempt}
        />
      ) : null}
      {result === null ? null : (
        <JudgedAside
          card={card}
          item={item}
          notesId={notesId}
          result={result}
          subject={subject}
        />
      )}
    </>
  );
};

// One card, answered and continued in one form: Enter checks the answer,
// and once judged, writes the missed one out or moves on. The one key does
// both, so the hand stays in place. As the card moves on, the word that
// stands on its line sinks behind the rule and the floor is swept. The next
// card is drawn at once, so that the word that sinks is never seen beside
// the one it is a copy of.
export const CardPractice = ({ repeated, ...input }: CardPracticeProps) => {
  const { item, subject } = input;
  const { kind, targetLanguage } = subject;
  const promptId = useId();
  const feedbackId = useId();
  const notesId = useId();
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
      flushSync(() => input.onNext(resolved));
    },
  });
  const { submission } = card;
  const { result, busy } = submission;
  // A definition is mostly read by a model, which takes seconds, so the
  // wait for its verdict is shown from the key on, also the few times the
  // verdict is there at once: for the book's own wording, and for an answer
  // judged before. Every other wait is shown once it has lasted.
  const waiting = useLingering(
    busy,
    kind === 'terms' && result === null && !card.skipping,
  );

  return (
    <form aria-busy={busy} onSubmit={card.onSubmit} ref={formRef}>
      <WordCard
        actions={
          <CardActions
            card={card}
            // The key reads out the verdict and then, for a word, what
            // stands under the key.
            describedBy={
              kind === 'language' ? `${feedbackId} ${notesId}` : feedbackId
            }
            kind={kind}
            waiting={waiting}
          />
        }
        aside={
          <UnderKey
            card={card}
            item={item}
            notesId={notesId}
            subject={subject}
          />
        }
        body={isListCourse(kind) ? 'page' : 'line'}
        instruction={practiceInstruction(item.direction, subject, repeated)}
        tools={
          // Only while there is a field to write in: the answer's, or the
          // one a missed answer is written out on.
          result === null || card.retype.field !== null ? (
            <CharacterPalette
              characters={card.characters}
              disabled={busy}
              fieldRef={card.inputRef}
            />
          ) : null
        }
        word={item.prompt}
        wordId={promptId}
        wordLang={foreignPromptLanguage(item.direction, targetLanguage)}
      >
        {result === null ? (
          <AnswerEntry
            busy={busy}
            checking={waiting && !card.skipping}
            dictation={card.dictation}
            inputRef={card.inputRef}
            kind={kind}
            onAnswerChange={submission.setAnswer}
            promptId={promptId}
            value={submission.submittedAnswer ?? submission.answer}
          />
        ) : (
          <Judged
            card={card}
            feedbackId={feedbackId}
            kind={kind}
            promptId={promptId}
            repeated={repeated}
            result={result}
          />
        )}
      </WordCard>
    </form>
  );
};
