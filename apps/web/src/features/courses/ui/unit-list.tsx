import { type ReactNode, useId } from 'react';
import { useOwnerTimeZone } from '../../../shared/dates/owner-time-zone';
import {
  bodyTextClass,
  linkedRowClass,
  rowListClass,
  sectionHeadingClass,
} from '../../../shared/ui/page-styles';
import type { CourseUnit } from '../schemas/course-units';
import { progressSummary } from './progress-status';

type UnitSectionProps = {
  readonly units: ReadonlyArray<CourseUnit>;
  // The unit's name as a link into the unit itself. The row carries no other
  // control, so opening a unit is the one thing this list does.
  readonly renderUnitLink: (unit: CourseUnit) => ReactNode;
  // Photographing a page, offered here by a book without words of its own.
  readonly importAction: ReactNode | null;
};

// A book's units in the book's order: each a row with its name and how far
// its words have come.
export const UnitSection = ({
  units,
  renderUnitLink,
  importAction,
}: UnitSectionProps) => {
  const headingId = useId();
  const timeZone = useOwnerTimeZone();
  return (
    <section
      aria-labelledby={headingId}
      className={`flex flex-col gap-3 ${bodyTextClass}`}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionHeadingClass} id={headingId}>
          Einheiten
        </h2>
        {importAction}
      </div>
      <ul className={rowListClass}>
        {units.map((unit) => (
          <li
            className={`${linkedRowClass} grid gap-x-8 gap-y-0.5 py-3.5 sm:grid-cols-[minmax(0,4fr)_minmax(0,11fr)] sm:items-baseline`}
            key={unit.id}
          >
            {renderUnitLink(unit)}
            <span className="text-muted-foreground">
              {progressSummary(unit, timeZone)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
