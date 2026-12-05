import type { ReactNode } from 'react';
import { faultClass } from '../../../shared/ui/fault-styles';
import { PageLayout } from '../../../shared/ui/page-layout';
import { BatchReviewProgress } from './batch-review-progress';
import { VerificationImage } from './verification-image';

type VerificationPageProps = {
  readonly backControl: ReactNode;
  readonly title: string;
  // The page's place in the stack it is checked with, or null for a page
  // checked on its own.
  readonly batch: { readonly position: number; readonly total: number } | null;
  // What went wrong with the last save or reading, or null.
  readonly error: string | null;
  readonly image: { readonly src: string; readonly alt: string };
  // What was read from the photograph, to check against it.
  readonly children: ReactNode;
};

// A photographed page beside what was read from it. The photograph stays in
// view while the reading is checked line by line.
export const VerificationPage = ({
  backControl,
  title,
  batch,
  error,
  image,
  children,
}: VerificationPageProps) => (
  <PageLayout backControl={backControl} title={title}>
    {batch === null ? null : (
      <BatchReviewProgress position={batch.position} total={batch.total} />
    )}
    {error === null ? null : (
      <p className={faultClass} role="alert">
        {error}
      </p>
    )}
    <div className="verification-workbench">
      <div className="verification-image-pane">
        <VerificationImage alt={image.alt} src={image.src} />
      </div>
      <div className="verification-form-pane">{children}</div>
    </div>
  </PageLayout>
);
