import { readFileSync } from 'node:fs';
import { createServer } from 'node:http2';
import { fakeProvidersPort, fakeSpeechPort } from '../server-address';
import type { ProviderScript } from './script';

// Stands in for the AI and speech providers that the server calls, so a
// journey decides what the model answers and never reaches or pays a real
// provider. A journey scripts an answer for requests that contain a text of
// its own, such as a word only it uses, so journeys running at once never
// get each other's answers. A model request without a script fails at once,
// as a provider that refuses the request would; speech without a script is a
// short silence.

const scripts: Array<ProviderScript> = [];
const speech = readFileSync(new URL('speech.mp3', import.meta.url));

const scriptFor = (
  provider: ProviderScript['provider'],
  request: string,
): ProviderScript | undefined =>
  scripts.findLast(
    (script) => script.provider === provider && request.includes(script.when),
  );

const waitFor = (script: ProviderScript | undefined) =>
  script?.delayMs === undefined
    ? Promise.resolve()
    : globalThis.Bun.sleep(script.delayMs);

type MessagesRequest = {
  readonly model?: string;
  readonly tools?: ReadonlyArray<{ readonly name: string }>;
};

// A Messages API answer that carries the scripted object, as the structured
// output the AI SDK asked for: a JSON text, or a call of the tool it named.
const modelAnswer = (body: MessagesRequest, output: unknown) => {
  const tool = body.tools?.[0]?.name;
  return Response.json({
    id: `msg_${crypto.randomUUID()}`,
    type: 'message',
    role: 'assistant',
    model: body.model ?? 'claude-sonnet-5-5',
    content:
      tool === undefined
        ? [{ type: 'text', text: JSON.stringify(output) }]
        : [
            {
              type: 'tool_use',
              id: `toolu_${crypto.randomUUID()}`,
              name: tool,
              input: output,
            },
          ],
    stop_reason: tool === undefined ? 'end_turn' : 'tool_use',
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20 },
  });
};

const refused = (status: number) =>
  Response.json(
    {
      type: 'error',
      error: { type: 'invalid_request_error', message: 'No scripted answer.' },
    },
    { status },
  );

const answerModel = async (request: Request) => {
  const text = await request.text();
  const script = scriptFor('anthropic', text);
  await waitFor(script);
  if (script === undefined || script.reply.kind === 'failure') {
    return refused(
      script?.reply.kind === 'failure' ? script.reply.status : 400,
    );
  }
  return modelAnswer(JSON.parse(text) as MessagesRequest, script.reply.output);
};

export const startFakeProviders = () =>
  globalThis.Bun.serve({
    hostname: '127.0.0.1',
    port: fakeProvidersPort,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      if (request.method === 'POST' && pathname === '/scripts') {
        scripts.push((await request.json()) as ProviderScript);
        return new Response(null, { status: 204 });
      }
      if (request.method === 'POST' && pathname.endsWith('/messages')) {
        return answerModel(request);
      }
      return new Response('Not a faked provider route.', { status: 404 });
    },
  });

// Polly's client speaks HTTP/2 without TLS to an endpoint given as http://.
export const startFakeSpeech = () =>
  createServer((request, response) => {
    const chunks: Array<Buffer> = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', async () => {
      const script = scriptFor('polly', Buffer.concat(chunks).toString());
      await waitFor(script);
      if (script?.reply.kind === 'failure') {
        response.writeHead(script.reply.status, {
          'content-type': 'application/json',
        });
        response.end(JSON.stringify({ message: 'Scripted failure.' }));
        return;
      }
      response.writeHead(200, {
        'content-type': 'audio/mpeg',
        'x-amzn-requestcharacters': '10',
      });
      response.end(speech);
    });
  }).listen(fakeSpeechPort, '127.0.0.1');
