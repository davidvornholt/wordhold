import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';
import { browserBaseUrl } from './browser/server-address';

const config = createBrowserTestConfig({
  baseUrl: browserBaseUrl,
  webServerCommand: 'bun --env-file=.env.local browser/serve.ts',
});

export default {
  ...config,
  // The shared configuration sets a worker count only on CI, one per core.
  // A journey spends much of its time waiting for the server and for the page
  // to settle before each accessibility scan, so that leaves the runner's
  // cores idle. Two workers per core ran the suite in about two thirds of the
  // time.
  ...(config.workers === undefined ? {} : { workers: '200%' }),
};
