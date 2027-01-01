import process from 'node:process';
import { Glob } from 'bun';

// Calls every API route without a session and fails with those that don't
// answer 401. auth-handler's integration test runs this against a temporary
// database.

const routesDirectory = `${import.meta.dir}/../src/routes/api`;

// Sign-in and the health check work without a session. The API definition
// asks for one in all of the CLI's routes.
const exemptRoutes = new Set(['auth/$.ts', 'health.ts', 'cli/$.ts']);

const recordId = '11111111-1111-4111-8111-111111111111';
const unauthorizedStatus = 401;

type Handler = (call: {
  readonly request: Request;
  readonly params: Readonly<Record<string, string>>;
}) => Promise<Response>;

const readHandlers = async (
  path: string,
): Promise<ReadonlyArray<[string, Handler]>> => {
  const { Route } = await import(`${routesDirectory}/${path}`);
  return Object.entries<Handler>(Route.options.server.handlers);
};

const answer = async (method: string, handler: Handler): Promise<string> => {
  const request = new Request('http://localhost/api', {
    method,
    ...(method === 'GET' ? {} : { body: 'upload' }),
  });
  try {
    const response = await handler({
      request,
      params: { entryId: recordId, pageId: recordId },
    });
    return response.status === unauthorizedStatus
      ? ''
      : `answered ${response.status}`;
  } catch (error) {
    return `failed with ${String(error)}`;
  }
};

const paths = [...new Glob('**/[!-]*.ts').scanSync(routesDirectory)].filter(
  (path) => !exemptRoutes.has(path),
);
const problems = await Promise.all(
  paths.map(async (path) => {
    const handlers = await readHandlers(path);
    const answers = await Promise.all(
      handlers.map(async ([method, handler]) => ({
        method,
        problem: await answer(method, handler),
      })),
    );
    return answers
      .filter(({ problem }) => problem !== '')
      .map(({ method, problem }) => `${method} ${path} ${problem}`);
  }),
);
const found = problems.flat();
if (paths.length === 0) {
  found.push(`No API routes in ${routesDirectory}`);
}
process.stdout.write(found.map((problem) => `${problem}\n`).join(''));
process.exit(found.length === 0 ? 0 : 1);
