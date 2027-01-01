import type { CourseStats } from '../schemas/dashboard-models';

// How much of a course already holds, drawn under the count that says it:
// a rule that is solid as far as the course's entries are known and faint
// for the rest, the way the bar of a practice round shows its cards. The
// count beside it says the same, so the bar is not read out, and it is
// left out where forced colors would paint it away.
export const KnownBar = ({
  known,
  entries,
}: Pick<CourseStats, 'known' | 'entries'>) => (
  <span
    aria-hidden="true"
    className="my-1.5 flex h-(--rule-thin) w-44 max-w-full forced-colors:hidden"
    data-known-bar=""
  >
    <span
      className="bg-foreground min-w-0 basis-0"
      style={{ flexGrow: known }}
    />
    <span
      className="bg-border min-w-0 basis-0"
      style={{ flexGrow: Math.max(0, entries - known) }}
    />
  </span>
);
