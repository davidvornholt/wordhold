// biome-ignore-all lint/correctness/noNodejsModules: experiment, to be reverted
// biome-ignore-all lint/style/noProcessEnv: experiment, to be reverted
import { spawn } from 'node:child_process';
import process from 'node:process';
import { createBrowserTestConfig } from '@davidvornholt/browser-testing/playwright-config';
import { browserBaseUrl } from './browser/server-address';

if (
  process.env.TEST_WORKER_INDEX === undefined &&
  process.env.VMSTAT_STARTED === undefined
) {
  process.env.VMSTAT_STARTED = '1';
  const vmstat = spawn('vmstat', ['-w', '5'], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  vmstat.unref();
}

const config = createBrowserTestConfig({
  baseUrl: browserBaseUrl,
  webServerCommand: 'bun --env-file=.env.local browser/serve.ts',
});

export default {
  ...config,
  reporter: 'list',
  globalTeardown: './browser/experiment-teardown.ts',
};
