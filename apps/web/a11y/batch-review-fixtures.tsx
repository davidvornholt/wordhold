import { VerificationPage } from '../src/features/import/ui/verification-page';
import { VerifyForm } from '../src/features/import/ui/verify-form';
import { fixtureBackControl } from './fixture-controls';
import { navigateToFixture } from './fixture-state';
import {
  photographedPage,
  verificationBooks,
  verificationEntries,
  verificationUnits,
} from './verification-fixture-data';

type BatchReviewFixtureProps = {
  readonly position: 1 | 2;
};

// The last page of a batch returns to the overview like a single page does.
const nextState = (position: 1 | 2) =>
  position === 1
    ? ('verification-batch-second' as const)
    : ('dashboard' as const);

export const BatchReviewFixture = ({ position }: BatchReviewFixtureProps) => (
  <VerificationPage
    backControl={fixtureBackControl('Seitenstapel', 'import-session')}
    batch={{ position, total: 2 }}
    error={null}
    image={{ alt: 'Fotografierte Vokabelseite', src: photographedPage }}
    title="English A2: Seite überprüfen"
  >
    <VerifyForm
      books={verificationBooks}
      busy={false}
      existingEntries={[]}
      generateExample={async () => ({
        target: 'This memory makes me smile.',
        native: 'Diese Erinnerung bringt mich zum Lächeln.',
      })}
      initialEntries={verificationEntries}
      initialUnitName="Unit 2"
      onSubmit={() => navigateToFixture(nextState(position))}
      submitLabel={(entryCount) =>
        position === 1
          ? `${entryCount} Einträge importieren und weiter`
          : `${entryCount} Einträge importieren`
      }
      targetLabel="Englisch"
      translateExample={async () => ({ native: 'Übersetzt.' })}
      units={verificationUnits}
    />
  </VerificationPage>
);
