import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

let root = '';

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'wordhold-compiled-'));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

const run = async (
  command: ReadonlyArray<string>,
  options: { cwd: string; env?: Record<string, string> },
) => {
  const child = Bun.spawn([...command], {
    ...options,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, exitCode };
};

// Agents run `wordhold` inside repositories other people wrote, so the
// compiled binary must not run a bunfig.toml preload or read a .env from the
// folder it starts in. Builds through the package's own build script, which
// the Nix package uses too; a later --outfile overrides the script's own.
describe('the compiled wordhold', () => {
  it('ignores bunfig.toml and .env in the folder it starts in', async () => {
    const binary = join(root, 'wordhold');
    const build = await run(
      [process.execPath, 'run', 'build', '--outfile', binary],
      { cwd: join(import.meta.dir, '../..') },
    );
    expect(build.exitCode).toBe(0);

    const workdir = join(root, 'foreign-repository');
    await mkdir(workdir);
    await writeFile(
      join(workdir, 'bunfig.toml'),
      'preload = ["./preload.js"]\n',
    );
    await writeFile(
      join(workdir, 'preload.js'),
      'require("node:fs").writeFileSync("preload-ran", "");\n',
    );
    await writeFile(
      join(workdir, '.env'),
      'WORDHOLD_SERVER=https://from-dotenv.invalid\n',
    );

    const result = await run([binary, 'status'], {
      cwd: workdir,
      // Built from entries because environment variable names are not
      // camelCase, and nothing from the caller's environment leaks in.
      env: Object.fromEntries([
        ['HOME', join(root, 'home')],
        ['XDG_CONFIG_HOME', join(root, 'home', 'config')],
      ]),
    });
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual({
      server: 'https://wordhold.vornholt.online',
      signedIn: false,
    });
    expect(await Bun.file(join(workdir, 'preload-ran')).exists()).toBe(false);
  }, 120_000);
});
