// biome-ignore-all lint/style/noDefaultExport: experiment, to be reverted
// biome-ignore-all lint/correctness/noNodejsModules: experiment, to be reverted
// biome-ignore-all lint/style/noProcessEnv: experiment, to be reverted
import { readFileSync } from 'node:fs';
import process from 'node:process';

export default () => {
  process.kill(Number(process.env.VMSTAT_PID));
  process.stderr.write(readFileSync('/tmp/vmstat.txt', 'utf8'));
  throw new Error('Experiment: fail so Turbo prints the suite output.');
};
