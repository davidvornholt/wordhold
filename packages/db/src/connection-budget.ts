// A Wordhold process opens two connection pools, because Effect's SQL client
// can't share connections with the drizzle client that better-auth needs.
// Pools can't lend each other idle connections, so their sizes together have
// to fit the smallest connection limit the app's role has in any environment:
// a query past a full pool waits, while a connection past the role's limit
// fails the request. A pull request preview allows its role 8 connections
// (personal-infra, infra/modules/pr-previews/default.nix). The 2 left over go
// to the migration and the sample-data seed, which a redeploy runs while the
// previous server still holds its pools.
export const effectPoolSize = 4;
export const drizzlePoolSize = 2;
