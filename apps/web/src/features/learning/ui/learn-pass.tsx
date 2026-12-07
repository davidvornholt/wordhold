import { type ReactNode, useRef, useState } from 'react';
import {
  type CourseSubject,
  courseNouns,
  isListCourse,
} from '../../../shared/directions';
import {
  type PrepareExamples,
  withoutExamples,
} from '../../../shared/examples/example-model';
import { useExampleWarmup } from '../../../shared/examples/use-example-warmup';
import type { Stood } from '../../../shared/letters/rise';
import {
  type PreparePitfalls,
  withoutPitfalls,
} from '../../../shared/pitfalls/pitfall-model';
import { usePitfallWarmup } from '../../../shared/pitfalls/use-pitfall-warmup';
import { CardRail } from '../../../shared/ui/card-rail';
import { FallStage } from '../../../shared/ui/fall-stage';
import { shelfPlaces } from '../../../shared/ui/shelf-places';
import { WordShelf } from '../../../shared/ui/word-shelf';
import type { LearnItem } from '../schemas/learning-models';
import { MET_HOLD, metWord } from '../services/met-words';
import { LearnDone } from './learn-done';
import { LearnEntry } from './learn-entry';

type LearnPassProps = {
  readonly items: ReadonlyArray<LearnItem>;
  readonly subject: CourseSubject;
  readonly onIntroduce: (item: LearnItem) => Promise<void>;
  readonly prepareExamples: PrepareExamples;
  readonly preparePitfalls: PreparePitfalls;
  readonly directionLabel: string;
  readonly completionControls: ReactNode;
};

// One bounded section in one direction. Each entry is recorded as met the
// moment it has been written correctly, so leaving halfway keeps what was
// learned and the next section resumes with the rest. The pass shows at once;
// example sentences and spelling pitfalls are prepared in pass order while it
// runs, the current card first. The words met so far stand on a shelf under
// the floor, and at the end they rise from there.
export const LearnPass = ({
  items,
  subject,
  onIntroduce,
  prepareExamples,
  preparePitfalls,
  directionLabel,
  completionControls,
}: LearnPassProps) => {
  const [index, setIndex] = useState(0);
  // Where the met words stood when the last card was left.
  const [risingFrom, setRisingFrom] = useState<ReadonlyMap<string, Stood>>(
    () => new Map(),
  );
  const shelfRef = useRef<HTMLUListElement>(null);
  // A definition or text has no example sentence or spelling pitfalls.
  const listCourse = isListCourse(subject.kind);
  const warmup = useExampleWarmup(
    items,
    listCourse ? withoutExamples : prepareExamples,
  );
  const pitfallsOf = usePitfallWarmup(
    items,
    listCourse ? withoutPitfalls : preparePitfalls,
  );
  const shown = warmup.items.at(index);
  const item =
    shown === undefined
      ? undefined
      : { ...shown, spellingPitfalls: pitfallsOf(shown) };
  const nouns = courseNouns(subject);
  // A subject or collection has one direction, so naming it adds nothing.
  const shownDirection = listCourse ? null : directionLabel;
  const met = items.slice(0, index).map((entry) => metWord(entry, subject));
  const rail =
    items.length === 0 ? null : (
      <CardRail
        description={`${index} von ${items.length} ${items.length === 1 ? nouns.singular : nouns.dativePlural} kennengelernt${shownDirection === null ? '' : ` · ${shownDirection}`}`}
        done={index}
        label={null}
        total={items.length}
      />
    );
  if (item === undefined) {
    return (
      <>
        {rail}
        <LearnDone
          controls={completionControls}
          directionLabel={shownDirection}
          learned={index}
          nouns={nouns}
          risingFrom={risingFrom}
          words={met}
        />
      </>
    );
  }
  return (
    <FallStage
      floor={
        <WordShelf
          label="Kennengelernt"
          listRef={shelfRef}
          words={met.map((word) => ({
            id: word.entryId,
            text: word.text,
            language: word.language,
            hold: MET_HOLD,
          }))}
        />
      }
    >
      {rail}
      <LearnEntry
        examplePending={
          item.example === null && !warmup.isSettled(item.entryId)
        }
        item={item}
        key={item.cardId}
        onLearned={async () => {
          await onIntroduce(item);
          setRisingFrom(shelfPlaces(shelfRef.current));
          setIndex(index + 1);
        }}
        subject={subject}
      />
    </FallStage>
  );
};
