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
      className="min-w-0 basis-0 bg-foreground"
      // biome-ignore lint/nursery/noInlineStyles: The share of the entries is data, not a design token.
      style={{ flexGrow: known }}
    />
    <span
      className="min-w-0 basis-0 bg-border"
      // biome-ignore lint/nursery/noInlineStyles: The share of the entries is data, not a design token.
      style={{ flexGrow: Math.max(0, entries - known) }}
    />
  </span>
);
