import {
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  type CourseSubject,
  directionLabel,
  isListCourse,
} from '../../../shared/directions';
import {
  copyDifference,
  copyDifferenceMessage,
} from '../../../shared/grading/copy-difference';
import { copyMistakeMessage } from '../../../shared/grading/recitation';
import { TEMPLATE_DROP } from '../../../shared/letters/entrance';
import { standsOnOneLine } from '../../../shared/letters/line-size';
import { RevealedWord } from '../../../shared/letters/revealed-word';
import { StandingWord } from '../../../shared/letters/standing-word';
import { useIsNarrow } from '../../../shared/letters/use-is-narrow';
import { shownPitfalls } from '../../../shared/pitfalls/pitfall-model';
import { answerCharacters } from '../../../shared/practice/answer-characters';
import {
  answerLanguage,
  cardAnswer,
  cardPrompt,
  foreignPromptLanguage,
} from '../../../shared/practice/card-texts';
import { ActionBar } from '../../../shared/ui/action-bar';
import {
  AnswerField,
  type AnswerFieldElement,
} from '../../../shared/ui/answer-field';
import { Button } from '../../../shared/ui/button';
import { CharacterPalette } from '../../../shared/ui/character-palette';
import { useFall } from '../../../shared/ui/fall-context';
import { faultClass } from '../../../shared/ui/fault-styles';
import { SoundButton } from '../../../shared/ui/sound-button';
import { SpellingPitfallNote } from '../../../shared/ui/spelling-pitfall-note';
import { useLingering } from '../../../shared/ui/use-lingering';
import { WordCard } from '../../../shared/ui/word-card';
import type { LearnItem } from '../schemas/learning-models';
import {
  copiesLearnDefinition,
  copiesLearnText,
  matchesLearnItem,
} from '../services/learn-check';
import { CopySource } from './copy-source';
import { LearnExample } from './learn-example';
import { useLearnAudio } from './use-learn-audio';

type LearnEntryProps = {
  readonly item: LearnItem;
  // Whether the word's example sentence is still being prepared.
  readonly examplePending: boolean;
  readonly subject: CourseSubject;
  // Records that this direction has been met. Only called once the learner has
  // written it correctly, and the next direction waits until it has been stored.
  readonly onLearned: () => Promise<void>;
};

// What the learner is asked to copy, and what is said when saving fails.
const copyLabels = {
  language: {
    field: 'Schreib die Antwort',
    // The word itself, until typing starts.
    placeholder: null,
    saveFailed: 'Die Vokabel wurde nicht gespeichert. Versuch es noch einmal.',
  },
  terms: {
    field: 'Schreib die Definition ab',
    placeholder: 'Hier abschreiben',
    saveFailed: 'Der Begriff wurde nicht gespeichert. Versuch es noch einmal.',
  },
  texts: {
    field: 'Schreib den Text ab',
    placeholder: 'Hier abschreiben',
    saveFailed: 'Der Text wurde nicht gespeichert. Versuch es noch einmal.',
  },
} as const satisfies Record<
  CourseSubject['kind'],
  {
    readonly field: string;
    readonly placeholder: string | null;
    readonly saveFailed: string;
  }
>;

const matchesCopy = (
  subject: CourseSubject,
  item: LearnItem,
  typed: string,
): boolean => {
  switch (subject.kind) {
    case 'texts':
      return copiesLearnText(item, typed);
    case 'terms':
      return copiesLearnDefinition(item, typed);
    case 'language':
      return matchesLearnItem(item, typed);
    default:
      return subject.kind satisfies never;
  }
};

// A missed word is typed again from scratch; a missed definition or text
// keeps the copy and names the first word that differs.
const missMessage = (
  subject: CourseSubject,
  item: LearnItem,
  typed: string,
) => {
  const answer = cardAnswer(item);
  switch (subject.kind) {
    case 'texts':
      return (
        copyMistakeMessage(answer, typed) ??
        'Noch nicht ganz. Schreib den Text genau so ab.'
      );
    case 'terms':
      return copyDifferenceMessage(copyDifference(answer, typed));
    case 'language':
      return 'Noch nicht ganz. Schreib die Vokabel genau so ab.';
    default:
      return subject.kind satisfies never;
  }
};

const actionLabelFor = (saving: boolean, saveFailed: boolean): string => {
  if (saving) {
    return 'Wird gespeichert …';
  }
  return saveFailed ? 'Erneut versuchen' : 'Weiter';
};

// A copy that did not match: what is said about it and what was typed. The
// count tells one miss from the next, also where the same was typed twice.
type Miss = {
  readonly message: string;
  readonly typed: string;
  readonly count: number;
};

// The word to copy as it stands on the line until typing starts: hollow,
// since it is not known yet. After a copy that did not match, the letters
// that were right stand filled and the wrong ones fall.
const Template = ({
  answer,
  lang,
  miss,
}: {
  readonly answer: string;
  readonly lang: string;
  readonly miss: Miss | null;
}) => {
  const fall = useFall();
  return miss === null ? (
    <StandingWord
      entrance={TEMPLATE_DROP}
      hold="firm"
      hollow={true}
      lang={lang}
      silent={true}
      text={answer}
    />
  ) : (
    <RevealedWord
      fall={fall?.get}
      key={miss.count}
      lang={lang}
      right={answer}
      typed={miss.typed}
    />
  );
};

// Under the line or page: what the last copy got wrong, and the word to
// listen to. The row keeps its height, so the key below keeps its place.
const UnderLine = ({
  message,
  children,
}: {
  readonly message: string | null;
  readonly children?: ReactNode;
}) => (
  <div className="mt-2 flex min-h-9 flex-wrap items-center gap-x-5">
    <p aria-live="polite" className="font-[650] empty:hidden">
      {message}
    </p>
    {children}
  </div>
);

// The copy being written and what became of the last one.
const useCopy = ({
  item,
  subject,
  onLearned,
}: Pick<LearnEntryProps, 'item' | 'subject' | 'onLearned'>) => {
  const [typed, setTyped] = useState('');
  const [miss, setMiss] = useState<Miss | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const inputRef = useRef<AnswerFieldElement>(null);
  const fall = useFall();
  useEffect(() => {
    if (busy) {
      return;
    }
    const focusTask = globalThis.setTimeout(() => inputRef.current?.focus());
    return () => globalThis.clearTimeout(focusTask);
  }, [busy]);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (!matchesCopy(subject, item, typed)) {
      setSaveFailed(false);
      setMiss({
        message: missMessage(subject, item, typed),
        typed,
        count: (miss?.count ?? 0) + 1,
      });
      if (subject.kind === 'language') {
        setTyped('');
      }
      inputRef.current?.focus();
      return;
    }
    setMiss(null);
    setBusy(true);
    setSaveFailed(false);
    try {
      // The letters of an earlier miss are swept as the card moves on.
      fall?.clear();
      await onLearned();
    } catch {
      setSaveFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return {
    typed,
    miss,
    busy,
    saveFailed,
    inputRef,
    onSubmit,
    onTyped: (value: string) => {
      setTyped(value);
      setSaveFailed(false);
    },
  };
};

type CopyFieldProps = Pick<LearnEntryProps, 'item' | 'subject'> & {
  readonly copy: ReturnType<typeof useCopy>;
  // The definition or text to copy, for a list course.
  readonly sourceId: string;
  readonly promptId: string;
  // What stands beside the verdict of the last copy.
  readonly children: ReactNode;
};

// The line a word is written on, with the word standing on it until typing
// starts, or the page a definition or text is copied onto.
const CopyField = ({
  item,
  subject,
  copy,
  sourceId,
  promptId,
  children,
}: CopyFieldProps) => {
  const inputId = useId();
  const templateId = useId();
  const narrow = useIsNarrow();
  const { kind } = subject;
  // Copied from the card rather than recalled.
  const copied = isListCourse(kind);
  const answer = cardAnswer(item);
  const answerLang = answerLanguage(item.direction, subject.targetLanguage);
  const templateShown = !copied && copy.typed === '';
  const hintId = copied ? sourceId : templateId;
  const stands = !copied && standsOnOneLine(answer, narrow);
  return (
    <div className={copied ? 'mt-6 sm:mt-8' : undefined}>
      <label className="sr-only" htmlFor={inputId}>
        {copyLabels[kind].field}
      </label>
      {templateShown ? (
        <span className="sr-only" id={templateId}>
          Vorlage: <span lang={answerLang}>{answer}</span>
        </span>
      ) : null}
      <AnswerField
        aria-describedby={
          copied || templateShown ? `${promptId} ${hintId}` : promptId
        }
        disabled={copy.busy}
        fieldRef={copy.inputRef}
        fits={answer}
        id={inputId}
        missed={copy.miss !== null}
        multiline={copied}
        onChange={copy.onTyped}
        placeholder={copyLabels[kind].placeholder ?? answer}
        stands={
          stands ? (
            <Template answer={answer} lang={answerLang} miss={copy.miss} />
          ) : undefined
        }
        value={copy.typed}
        wraps={!(copied || stands)}
      />
      <UnderLine message={copy.miss?.message ?? null}>{children}</UnderLine>
    </div>
  );
};

// One direction of the learning pass. A word's answer stands on the line it
// is written on, then disappears once typing begins so the learner has to
// hold it in memory. A definition or text is too long for that, so it stays
// on the card and is copied; recalling it is left to practice. Being wrong
// only asks again.
export const LearnEntry = ({
  item,
  examplePending,
  subject,
  onLearned,
}: LearnEntryProps) => {
  const sourceId = useId();
  const promptId = useId();
  const { kind, targetLanguage } = subject;
  const copy = useCopy({ item, subject, onLearned });
  // The key says that the copy is being saved only once that lasts. Until
  // then it stays as it is, and the card refuses a second copy itself.
  const saving = useLingering(copy.busy);
  const audio = useLearnAudio({ item, pending: examplePending });
  return (
    <form aria-busy={copy.busy} onSubmit={copy.onSubmit}>
      <WordCard
        actions={
          <ActionBar
            primary={
              <Button
                disabled={saving || copy.typed.trim() === ''}
                enter={true}
                type="submit"
              >
                {actionLabelFor(saving, copy.saveFailed)}
              </Button>
            }
            secondary={null}
          />
        }
        aside={
          kind === 'language' ? (
            <LearnExample
              covered={copy.typed !== ''}
              item={item}
              pending={examplePending}
              sentence={audio.sentence}
              targetLanguage={targetLanguage}
            />
          ) : null
        }
        body={kind === 'language' ? 'line' : 'page'}
        instruction={
          kind === 'language'
            ? directionLabel(item.direction, subject)
            : copyLabels[kind].field
        }
        tools={
          <CharacterPalette
            characters={answerCharacters(
              kind,
              answerLanguage(item.direction, targetLanguage),
            )}
            disabled={copy.busy}
            fieldRef={copy.inputRef}
          />
        }
        word={cardPrompt(item)}
        wordId={promptId}
        wordLang={foreignPromptLanguage(item.direction, targetLanguage)}
      >
        {kind === 'language' ? null : (
          <CopySource definitionId={sourceId} item={item} kind={kind} />
        )}
        <CopyField
          copy={copy}
          item={item}
          promptId={promptId}
          sourceId={sourceId}
          subject={subject}
        >
          {kind !== 'language' || audio.word === null ? null : (
            <SoundButton label="Wort anhören" sound={audio.word} />
          )}
        </CopyField>
        {kind === 'language' ? (
          <SpellingPitfallNote
            covered={copy.typed !== ''}
            language={targetLanguage}
            pitfalls={shownPitfalls(item)}
          />
        ) : null}
        {copy.saveFailed ? (
          <p className={faultClass} role="alert">
            {copyLabels[kind].saveFailed}
          </p>
        ) : null}
      </WordCard>
    </form>
  );
};
