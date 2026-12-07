import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useMatches,
} from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { getSessionUser } from '../shared/auth/session-fn';
import { OwnerTimeZoneContext } from '../shared/dates/owner-time-zone';
import { loadOwnerTimeZone } from '../shared/dates/owner-time-zone-fn';
import { documentLanguage } from '../shared/routing/document-language';
import {
  RootError,
  RootNotFound,
  RootPending,
} from '../shared/routing/root-feedback';
import { redirectUnauthorizedRoute } from '../shared/routing/root-guard';
import { usesFocusShell } from '../shared/routing/shell';
import { AppShell } from '../shared/ui/app-shell';
import { listenForScreenKeys } from '../shared/ui/screen-keys';
import { wordmarkLinkClass } from '../shared/ui/shell-styles';
import { Wordmark } from '../shared/ui/wordmark';
import appCss from '../styles.css?url';

type RootDocumentProps = {
  readonly children: ReactNode;
};

const RootDocument = ({ children }: RootDocumentProps) => (
  <html lang={documentLanguage}>
    <head>
      <HeadContent />
      {/* The theme's background colors (--background in light and dark, as
          sRGB), so the browser bar and the installed app's status bar blend
          into the page. They are written here because `head` keeps only one
          meta tag per name. */}
      <meta
        content="#faefad"
        media="(prefers-color-scheme: light)"
        name="theme-color"
      />
      <meta
        content="#111e3b"
        media="(prefers-color-scheme: dark)"
        name="theme-color"
      />
    </head>
    <body>
      {children}
      <Scripts />
    </body>
  </html>
);

const RootLayout = () => {
  const matches = useMatches();
  if (usesFocusShell(matches)) {
    return <Outlet />;
  }
  return (
    <AppShell
      home={
        <Link className={wordmarkLinkClass} to="/">
          <Wordmark />
        </Link>
      }
    >
      <Outlet />
    </AppShell>
  );
};

const RootRoute = () => {
  // Enter presses the key of whatever screen is shown, and Escape takes
  // its way back.
  useEffect(listenForScreenKeys, []);
  return (
    <OwnerTimeZoneContext value={Route.useLoaderData()}>
      <RootLayout />
    </OwnerTimeZoneContext>
  );
};

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Wordhold' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }),
  beforeLoad: ({ location }) =>
    redirectUnauthorizedRoute(location.pathname, getSessionUser),
  loader: () => loadOwnerTimeZone(),
  shellComponent: RootDocument,
  component: RootRoute,
  errorComponent: RootError,
  notFoundComponent: RootNotFound,
  pendingComponent: RootPending,
});
