import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';
import { browserBaseUrl } from './browser/server-address';

// On CI the shared configuration runs one worker per core. More workers than
// cores do not finish sooner on the four-core runner, because the journeys
// then share the CPU, and the longest journeys pass their 30 s timeout
// whenever the runner is a little slower than usual (#372).
export default createBrowserTestConfig({
  baseUrl: browserBaseUrl,
  webServerCommand: 'bun --env-file=.env.local browser/serve.ts',
});
