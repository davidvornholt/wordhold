import postgres from 'postgres';
import { drizzlePoolSize } from './connection-budget';

export const postgresOptionsForUrl = (url: string) => {
  const { hostname } = new URL(url);
  if (!hostname.toLowerCase().startsWith('%2f')) {
    return {};
  }
  return { host: decodeURIComponent(hostname) } as const;
};

export const makePostgresConnection = (url: string) =>
  postgres(url, { ...postgresOptionsForUrl(url), max: drizzlePoolSize });
