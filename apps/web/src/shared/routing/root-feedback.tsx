import { type ErrorComponentProps, useRouter } from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { TITLE_DROP } from '../letters/entrance';
import { StandingWord } from '../letters/standing-word';
import { actionClass } from '../ui/action-styles';
import { AppShell } from '../ui/app-shell';
import { Button } from '../ui/button';
import { EnterGlyph } from '../ui/enter-glyph';
import { FallenWord } from '../ui/fallen-word';
import { listenForScreenKeys } from '../ui/screen-keys';
import { wordmarkLinkClass } from '../ui/shell-styles';
import { Wordmark } from '../ui/wordmark';
import { isMissingRecordError } from './missing-record';
import { retryRoute } from './root-feedback-state';

// What the letters of these pages are set from: the page that is not there.
const subject = 'Seite';

// The size of the letters that say what happened.
const sceneSize = 'text-[4.5rem] sm:text-[min(9.5rem,17svh)]';

const headingClass =
  'max-w-[22em] text-balance font-display text-[1.75rem] sm:text-[2.5rem]';
const textClass =
  'max-w-prose text-base text-muted-foreground sm:text-[1.0625rem]';

type RecoveryPageProps = {
  // What happened, said with letters.
  readonly scene: ReactNode;
  readonly children: ReactNode;
};

const RecoveryPage = ({ scene, children }: RecoveryPageProps) => (
  <main className="page-column flex flex-col pt-[7svh] pb-12">
    <div className={sceneSize}>{scene}</div>
    <div className="flex flex-col items-start gap-4 pt-6 sm:pt-8">
      {children}
    </div>
  </main>
);

// A page shown in place of the whole root layout draws the top bar itself,
// so the wordmark stands where it always stands. Recovery pages render
// before the router is ready, so they use plain anchors instead of typed
// router links.
const Bare = ({ children }: { readonly children: ReactNode }) => {
  // The root layout listens for Enter and Escape; where it is replaced,
  // this does.
  useEffect(listenForScreenKeys, []);
  return (
    <AppShell
      home={
        <a className={wordmarkLinkClass} href="/">
          <Wordmark />
        </a>
      }
    >
      {children}
    </AppShell>
  );
};

// A page that does not exist: its word stands on the shelf in outlines, the
// way a letter that is missing is drawn.
const NotFoundPage = () => (
  <RecoveryPage
    scene={
      <span
        aria-hidden="true"
        className="shelf inline-flex items-end ps-[0.03em] pe-[0.1em]"
      >
        <StandingWord
          entrance={TITLE_DROP}
          hold="held"
          hollow={true}
          silent={true}
          text={subject}
        />
      </span>
    }
  >
    <h1 className={headingClass}>Diese Seite wurde nicht gefunden.</h1>
    <p className={textClass}>
      Der Link ist nicht mehr gültig oder die Seite wurde entfernt.
    </p>
    <a className={actionClass('primary', 'mt-2')} data-enter-key="" href="/">
      Zur Übersicht
      <EnterGlyph />
    </a>
  </RecoveryPage>
);

// The router renders this inside the root layout, under its top bar.
export const RootNotFound = () => <NotFoundPage />;

// A page that could not be loaded: its word falls from the shelf.
export const RootError = ({ error }: ErrorComponentProps) => {
  const router = useRouter();
  if (isMissingRecordError(error)) {
    return (
      <Bare>
        <NotFoundPage />
      </Bare>
    );
  }

  return (
    <Bare>
      <RecoveryPage scene={<FallenWord text={subject} />}>
        <h1 className={headingClass}>
          Wordhold konnte diese Seite nicht laden.
        </h1>
        <p className={textClass}>
          Versuche es erneut. Wenn deine Anmeldung abgelaufen ist, kehre zur
          Startseite zurück und melde dich neu an.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Button enter={true} onClick={() => retryRoute(router.invalidate)}>
            Erneut versuchen
          </Button>
          <a className={actionClass('quiet')} href="/">
            Zur Startseite und Anmeldung
          </a>
        </div>
      </RecoveryPage>
    </Bare>
  );
};

// A page that is on its way: the shelf is there, the word is not yet.
export const RootPending = () => (
  <Bare>
    <main aria-busy="true" className="page-column flex flex-col pt-[7svh]">
      <div aria-hidden="true" className={sceneSize}>
        <div className="shelf h-[0.66em] w-[2.4em] animate-appear" />
      </div>
      <p
        aria-live="polite"
        className={`pt-6 sm:pt-8 ${textClass}`}
        role="status"
      >
        Seite wird geladen …
      </p>
    </main>
  </Bare>
);
