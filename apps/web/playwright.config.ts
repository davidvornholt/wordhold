import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';
import { browserBaseUrl } from './browser/server-address';

const config = createBrowserTestConfig({
  baseUrl: browserBaseUrl,
  webServerCommand: 'bun --env-file=.env.local browser/serve.ts',
});

export default {
  ...config,
  // The shared configuration sets a worker count only on CI, one per core.
  // The journeys wait for the page to settle before each accessibility scan,
  // which left a fifth of the runner's CPU idle with one worker per core, so
  // CI runs a quarter more. Twice as many overloaded the runner until
  // journeys timed out.
  ...(config.workers === undefined ? {} : { workers: '125%' }),
};
