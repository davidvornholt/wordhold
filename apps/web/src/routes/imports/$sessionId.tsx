import { createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { batchReviewSearchFor } from '../../features/import/schemas/batch-review-search';
import { getImportSession } from '../../features/import/server-fns';
import { ImportSessionStack } from '../../features/import/ui/import-session-stack';
import { useOwnerTimeZone } from '../../shared/dates/owner-time-zone';
import { formatShortDate } from '../../shared/dates/zoned-format';
import { notFoundOnMissingRecord } from '../../shared/routing/missing-record';
import { ActionLink } from '../../shared/ui/action-link';
import { BackLink } from '../../shared/ui/back-link';
import { PageLayout } from '../../shared/ui/page-layout';

const ImportSessionScreen = () => {
  const session = Route.useLoaderData();
  const timeZone = useOwnerTimeZone();
  const pageIds = session.pages.map((page) => page.id);
  const firstPendingPage = session.pages.find(
    (page) => page.status === 'awaiting_verification',
  );
  const firstPendingIndex = session.pages.findIndex(
    (page) => page.status === 'awaiting_verification',
  );
  let reviewAction: ReactNode;
  if (!session.isComplete) {
    reviewAction = (
      <p className="text-muted-foreground text-sm" role="status">
        Die restlichen Seiten werden noch verarbeitet.
      </p>
    );
  } else if (firstPendingPage === undefined) {
    reviewAction = (
      <ActionLink to="/" variant="quiet">
        Zur Übersicht
      </ActionLink>
    );
  } else {
    reviewAction = (
      <ActionLink
        params={{ pageId: firstPendingPage.id }}
        search={batchReviewSearchFor(pageIds, firstPendingPage.id)}
        to="/pages/$pageId/verify"
      >
        {firstPendingIndex === 0 ? 'Prüfung beginnen' : 'Prüfung fortsetzen'}
      </ActionLink>
    );
  }

  return (
    <PageLayout
      backControl={<BackLink to="/">Übersicht</BackLink>}
      title={`${session.courseName}: Seitenstapel`}
    >
      <p className="-mt-4 text-muted-foreground text-sm">
        Import vom {formatShortDate(session.capturedAt, timeZone)}
      </p>
      <ImportSessionStack
        pageImageSource={(page) => `/api/pages/${page.id}/image`}
        pages={session.pages}
        reviewOrder={session.reviewOrder}
        reviewAction={reviewAction}
      />
    </PageLayout>
  );
};

export const Route = createFileRoute('/imports/$sessionId')({
  onError: notFoundOnMissingRecord,
  loader: ({ params }) => getImportSession({ data: params.sessionId }),
  component: ImportSessionScreen,
});
