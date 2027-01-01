import { readFileSync } from 'node:fs';
import { createServer, type Http2ServerResponse } from 'node:http2';
import { crc32 } from 'node:zlib';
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

// Held answers by the `when` of their script, released by the journey.
const releases = new Map<string, PromiseWithResolvers<void>>();
const releaseFor = (when: string) => {
  const release = releases.get(when) ?? Promise.withResolvers<void>();
  releases.set(when, release);
  return release;
};

const waitFor = async (script: ProviderScript | undefined) => {
  if (script?.held === true) {
    await releaseFor(script.when).promise;
  }
  if (script?.delayMs !== undefined) {
    await globalThis.Bun.sleep(script.delayMs);
  }
};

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
    model: body.model ?? 'claude-sonnet-5-6',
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
        const script = (await request.json()) as ProviderScript;
        if (script.held === true) {
          // A retried journey holds the answer again, so the release of its
          // earlier attempt lets go only what that attempt was still waiting for.
          releases.get(script.when)?.resolve();
          releases.delete(script.when);
        }
        scripts.push(script);
        return new Response(null, { status: 204 });
      }
      if (request.method === 'POST' && pathname === '/releases') {
        const { when } = (await request.json()) as { readonly when: string };
        releaseFor(when).resolve();
        return new Response(null, { status: 204 });
      }
      if (request.method === 'POST' && pathname.endsWith('/messages')) {
        return answerModel(request);
      }
      return new Response('Not a faked provider route.', { status: 404 });
    },
  });

// One message of the AWS event stream: its lengths and their checksum, then
// string headers, the payload, and a checksum of all of it.
const eventMessage = (
  headers: Record<string, string>,
  payload: Buffer,
): Buffer => {
  const headerBytes = Buffer.concat(
    Object.entries(headers).map(([name, value]) => {
      const nameBytes = Buffer.from(name);
      const valueBytes = Buffer.from(value);
      const header = Buffer.alloc(4 + nameBytes.length + valueBytes.length);
      header.writeUInt8(nameBytes.length, 0);
      nameBytes.copy(header, 1);
      header.writeUInt8(7, 1 + nameBytes.length);
      header.writeUInt16BE(valueBytes.length, 2 + nameBytes.length);
      valueBytes.copy(header, 4 + nameBytes.length);
      return header;
    }),
  );
  const prelude = Buffer.alloc(8);
  prelude.writeUInt32BE(16 + headerBytes.length + payload.length, 0);
  prelude.writeUInt32BE(headerBytes.length, 4);
  const preludeCrc = Buffer.alloc(4);
  preludeCrc.writeUInt32BE(crc32(prelude), 0);
  const message = Buffer.concat([prelude, preludeCrc, headerBytes, payload]);
  const messageCrc = Buffer.alloc(4);
  messageCrc.writeUInt32BE(crc32(message), 0);
  return Buffer.concat([message, messageCrc]);
};

// How many bytes of sound the AudioEvent messages of an event stream carry.
// The client signs each event and sends it as the payload of an envelope.
const soundBytes = (stream: Buffer, depth = 0): number => {
  let total = 0;
  let offset = 0;
  while (offset + 16 <= stream.length) {
    const length = stream.readUInt32BE(offset);
    const headersLength = stream.readUInt32BE(offset + 4);
    if (length < 16 + headersLength || offset + length > stream.length) {
      break;
    }
    const headers = stream.subarray(offset + 12, offset + 12 + headersLength);
    const payload = stream.subarray(
      offset + 12 + headersLength,
      offset + length - 4,
    );
    if (headers.includes(':event-type')) {
      total += headers.includes('AudioEvent') ? payload.length : 0;
    } else if (depth === 0) {
      total += soundBytes(payload, depth + 1);
    }
    offset += length;
  }
  return total;
};

// Transcribe answers a finished recording with one final result, and refuses
// a stream that carries no sound, as the real service would hear nothing.
const answerTranscription = (response: Http2ServerResponse, audio: Buffer) => {
  const script = scriptFor('transcribe', audio.toString('latin1'));
  if (
    script === undefined ||
    script.reply.kind === 'failure' ||
    soundBytes(audio) === 0
  ) {
    response.writeHead(400, {
      'content-type': 'application/json',
      'x-amzn-errortype': 'BadRequestException',
    });
    response.end(JSON.stringify({ message: 'No scripted transcript.' }));
    return;
  }
  response.writeHead(200, {
    'content-type': 'application/vnd.amazon.eventstream',
    'x-amzn-request-id': crypto.randomUUID(),
    'x-amzn-transcribe-session-id': crypto.randomUUID(),
  });
  response.end(
    eventMessage(
      {
        ':message-type': 'event',
        ':event-type': 'TranscriptEvent',
        ':content-type': 'application/json',
      },
      Buffer.from(
        JSON.stringify({
          Transcript: {
            Results: [
              {
                IsPartial: false,
                Alternatives: [{ Transcript: script.reply.output }],
              },
            ],
          },
        }),
      ),
    ),
  );
};

// Polly's and Transcribe's clients speak HTTP/2 without TLS to an endpoint
// given as http://.
export const startFakeSpeech = () =>
  createServer((request, response) => {
    const chunks: Array<Buffer> = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    const answer = async () => {
      if (request.url.startsWith('/stream-transcription')) {
        answerTranscription(response, Buffer.concat(chunks));
        return;
      }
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
    };
    request.on('end', () => void answer());
  }).listen(fakeSpeechPort, '127.0.0.1');
