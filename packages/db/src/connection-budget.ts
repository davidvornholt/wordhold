// A Wordhold process opens three connection pools: the application's Effect
// client, a separate Effect client for statements that must commit apart from
// application transactions, and the drizzle client that better-auth needs.
// Pools can't lend each other idle connections, so their sizes together have
// to fit the smallest connection limit the app's role has in any environment:
// a query past a full pool waits, while a connection past the role's limit
// fails the request. A pull request preview allows its role 8 connections
// (personal-infra, infra/modules/pr-previews/default.nix). The pools take 7.
// The one spare covers the moment in which a pool replaces a connection and
// the old one has not closed yet. A redeploy needs none, because the preview
// stops the server before it migrates and seeds.
export const effectPoolSize = 4;
export const separatePoolSize = 1;
export const drizzlePoolSize = 2;
