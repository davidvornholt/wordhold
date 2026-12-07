import { SettingsIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ActionVariant } from '../src/shared/ui/action-styles';
import { Button } from '../src/shared/ui/button';
import { type FixtureState, navigateToFixture } from './fixture-state';

// Fixtures run without the router, so navigation renders as buttons styled
// through the same action primitives the app uses for its links.
export const fixtureControl = (
  label: string,
  destination: FixtureState,
  variant: ActionVariant,
) => (
  <Button onClick={() => navigateToFixture(destination)} variant={variant}>
    {label}
  </Button>
);

// The screen's key: the one solid action, which Enter presses.
export const fixtureKey = (label: string, destination: FixtureState) => (
  <Button
    enter={true}
    onClick={() => navigateToFixture(destination)}
    variant="primary"
  >
    {label}
  </Button>
);

// The way back from a summary: the screen's key where it stands alone, a
// link beside the key otherwise.
export const fixtureSummaryBack =
  (label: string, destination: FixtureState) => (key: boolean) => (
    <Button
      enter={key}
      onClick={() => navigateToFixture(destination)}
      variant={key ? 'primary' : 'quiet'}
    >
      {label}
    </Button>
  );

export const fixtureBackControl = (
  label: string,
  destination: FixtureState,
) => (
  <button
    aria-keyshortcuts="Escape"
    className="inline-flex min-h-11 w-fit items-center gap-2.5 font-[650] focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3"
    data-back-link=""
    onClick={() => navigateToFixture(destination)}
    type="button"
  >
    <span>←</span>
    <span className="underline decoration-2 underline-offset-4">{label}</span>
  </button>
);

// A square glyph control, such as the settings beside a course's title.
export const fixtureIconControl = (
  label: string,
  destination: FixtureState,
  icon: ReactNode,
) => (
  <Button
    aria-label={label}
    onClick={() => navigateToFixture(destination)}
    title={label}
    variant="icon"
  >
    {icon}
  </Button>
);

// The gear beside a course's title, leading to its settings.
export const fixtureSettingsControl = (destination: FixtureState) =>
  fixtureIconControl(
    'Einstellungen',
    destination,
    <SettingsIcon aria-hidden={true} className="size-5" />,
  );
