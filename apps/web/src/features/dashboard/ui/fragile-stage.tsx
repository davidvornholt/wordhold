import type { ReactNode } from 'react';
import { dropInTurn } from '../../../shared/letters/entrance';
import { StandingWord } from '../../../shared/letters/standing-word';
import { useIdleRock } from '../../../shared/letters/use-idle-rock';
import { WordFit } from '../../../shared/letters/word-fit';
import {
  type FragileCandidate,
  type FragileGroup,
  fragileActionLabel,
  fragileGroups,
} from '../schemas/dashboard-models';

// The first candidate stands large on a line of its own, the others share
// the lines below it. On a phone each takes a line.
const firstClass =
  'basis-full [--word-max:3.75rem] sm:[--word-max:min(8.875rem,17.8svh)]';
const otherClass =
  'max-sm:basis-full [--word-max:3.75rem] sm:[--word-max:min(5.5rem,11svh)]';

type FragileStageProps = {
  readonly candidates: ReadonlyArray<FragileCandidate>;
  // How many words drop onto the page before these, so they follow in turn.
  readonly after: number;
  // Null where the words are only read, such as in the administrator's view
  // of another person.
  readonly renderPracticeAction:
    | ((group: FragileGroup, label: string) => ReactNode)
    | null;
};

// The words that went wrong several times lately stand here in letters
// that do not hold yet: they lean, and they rock when the pointer passes
// or now and then on their own. The actions practise exactly these words,
// one sitting per course.
export const FragileStage = ({
  candidates,
  after,
  renderPracticeAction,
}: FragileStageProps) => {
  const report = useIdleRock();
  if (candidates.length === 0) {
    return null;
  }
  const groups = fragileGroups(candidates.map((candidate) => candidate.entry));
  return (
    <section className="mt-5.5 grid gap-x-6 sm:mt-7.5 sm:grid-cols-[auto_1fr] sm:items-baseline">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <h2 className="font-[650]">Wackelkandidaten</h2>
        <p className="text-muted-foreground">
          {/* On a phone the note takes a line of its own, which a dot would
              only open. */}
          <span aria-hidden="true" className="max-sm:hidden">
            ·{' '}
          </span>
          zuletzt mehrfach danebengegangen
        </p>
      </div>
      <div className="@container sm:col-span-2">
        <ul className="mt-5 flex flex-wrap items-end gap-x-16 gap-y-5 sm:mt-8 sm:gap-y-6">
          {candidates.map((candidate, position) => (
            <WordFit
              as="li"
              className={`flex flex-col items-start ${position === 0 ? firstClass : otherClass}`}
              key={candidate.entry.entryId}
              words={[{ text: candidate.text, hold: 'shaky' }]}
            >
              <span className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]">
                <StandingWord
                  entrance={dropInTurn(after + position)}
                  hold="shaky"
                  lang={candidate.language}
                  onStand={(word) => report(candidate.entry.entryId, word)}
                  text={candidate.text}
                />
              </span>
              <p className="mt-2 font-[650] text-[0.9375rem] max-sm:text-sm">
                {candidate.entry.failures}× daneben{' '}
                <span className="font-[450] text-muted-foreground">
                  · {candidate.entry.courseName}
                </span>
              </p>
            </WordFit>
          ))}
        </ul>
      </div>
      {/* Read after the words, and set beside the heading where there is
          room. */}
      {renderPracticeAction === null ? null : (
        <div className="flex flex-wrap gap-x-6 max-sm:mt-3 sm:col-start-2 sm:row-start-1">
          {groups.map((group) => (
            <div key={group.courseId}>
              {renderPracticeAction(
                group,
                fragileActionLabel(group, groups.length),
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
