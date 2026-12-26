import { describe, expect, it } from 'bun:test';
import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RootError, RootNotFound, RootPending } from './root-feedback';

// The error page reaches the router to load the page again.
const router = createRouter({ routeTree: createRootRoute() });
const inRouter = (node: ReactNode) => (
  <RouterContextProvider router={router}>{node}</RouterContextProvider>
);

describe('root route feedback', () => {
  it('offers retry and sign-in recovery after a dependency failure', () => {
    const markup = renderToStaticMarkup(
      inRouter(
        <RootError
          error={new Error('Datenbank nicht erreichbar.')}
          reset={() => undefined}
        />,
      ),
    );

    expect(markup).toContain('Erneut versuchen');
    expect(markup).toContain('Zur Startseite und Anmeldung');
  });

  it('uses not-found recovery for a missing record', () => {
    const markup = renderToStaticMarkup(
      inRouter(
        <RootError
          error={new Error('Seite nicht gefunden.')}
          reset={() => undefined}
        />,
      ),
    );

    expect(markup).toContain('Diese Seite wurde nicht gefunden.');
    expect(markup).toContain('href="/"');
  });

  it('gives unknown routes a home recovery', () => {
    const markup = renderToStaticMarkup(<RootNotFound />);
    expect(markup).toContain('Zur Übersicht');
  });

  it('announces pending loader navigation', () => {
    const markup = renderToStaticMarkup(<RootPending />);
    expect(markup).toContain('role="status"');
    expect(markup).toContain('Seite wird geladen');
  });
});
