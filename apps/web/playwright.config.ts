import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';
import { browserBaseUrl } from './browser/server-address';

export default createBrowserTestConfig({
  baseUrl: browserBaseUrl,
  webServerCommand: 'bun --env-file=.env.local browser/serve.ts',
});
