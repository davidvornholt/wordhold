import { ImportSessionStack } from '../src/features/import/ui/import-session-stack';
import { PageLayout } from '../src/shared/ui/page-layout';
import { fixtureBackControl, fixtureKey } from './fixture-controls';
import { photographedPage } from './verification-fixture-data';

const pages = [
  {
    id: 'page-1',
    pageNumber: 46,
    position: 0,
    status: 'awaiting_verification' as const,
    extractionReady: true,
  },
  {
    id: 'page-2',
    pageNumber: 47,
    position: 1,
    status: 'awaiting_verification' as const,
    extractionReady: true,
  },
];

export const ImportSessionFixture = () => (
  <PageLayout
    backControl={fixtureBackControl('Übersicht', 'dashboard')}
    title="English A2: Seitenstapel"
  >
    <ImportSessionStack
      capturedOn="24.8.2026"
      pageImageSource={() => photographedPage}
      pages={pages}
      reviewAction={fixtureKey('Prüfung beginnen', 'verification-batch-first')}
      reviewOrder="page_number"
    />
  </PageLayout>
);
