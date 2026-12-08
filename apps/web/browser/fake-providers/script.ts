// biome-ignore lint/correctness/noUnresolvedImports: @playwright/test re-exports Page through playwright/test, a chain Biome does not follow.
import type { Page } from '@playwright/test';
import { fakeProvidersUrl } from '../server-address';

// What the fake provider answers to requests whose body contains `when`.
// The latest script that matches wins.
export type ProviderScript = {
  readonly provider: 'anthropic' | 'polly' | 'transcribe';
  readonly when: string;
  readonly delayMs?: number;
  // The answer waits until the journey releases it with `releaseModel`.
  readonly held?: boolean;
  readonly reply:
    | { readonly kind: 'output'; readonly output: unknown }
    | { readonly kind: 'failure'; readonly status: number };
};

const post = async (path: string, body: unknown): Promise<void> => {
  const response = await fetch(`${fakeProvidersUrl}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`The fake providers refused ${path}: ${response.status}`);
  }
};

const addScript = (script: ProviderScript): Promise<void> =>
  post('/scripts', script);

// The model answers a request that mentions `when` with `output`, the object
// the app's schema for that request describes.
export const modelAnswers = (
  when: string,
  output: unknown,
  options: { readonly delayMs?: number; readonly held?: boolean } = {},
) =>
  addScript({
    provider: 'anthropic',
    when,
    reply: { kind: 'output', output },
    ...options,
  });

// The model sends its held answer to a request that mentions `when`, at once
// if that request is still to come. A journey holds an answer rather than
// delaying it for a fixed time when it looks at the page while it waits,
// because on a busy runner the looking can take longer than any delay.
export const releaseModel = (when: string): Promise<void> =>
  post('/releases', { when });

// The model fails a request that mentions `when`, as an overloaded provider would.
export const modelFails = (
  when: string,
  options: { readonly delayMs?: number; readonly status?: number } = {},
) =>
  addScript({
    provider: 'anthropic',
    when,
    reply: { kind: 'failure', status: options.status ?? 400 },
    ...(options.delayMs === undefined ? {} : { delayMs: options.delayMs }),
  });

// Speech for a text that contains `when` fails, or arrives late.
export const speechFails = (when: string) =>
  addScript({
    provider: 'polly',
    when,
    reply: { kind: 'failure', status: 400 },
  });

export const speechTakes = (when: string, delayMs: number) =>
  addScript({
    provider: 'polly',
    when,
    delayMs,
    reply: { kind: 'output', output: null },
  });

// A recording carries no text of its own for a script to match, so a
// journey that dictates puts a mark only it uses in front of its page's
// recordings on their way to the server, a moment of noise to a real
// recognizer, and scripts what recordings with that mark are heard as. A
// recording without a script fails. Routes for dictations that the journey
// adds later run first and must hand the request on with `route.fallback()`.
export const markRecordings = async (page: Page): Promise<string> => {
  // 46 bytes, so the audio still holds whole 16-bit samples.
  const mark = `recording-${crypto.randomUUID()}`;
  await page.route('**/api/dictations', (route) =>
    route.continue({
      postData: Buffer.concat([
        Buffer.from(mark),
        route.request().postDataBuffer() ?? Buffer.alloc(0),
      ]),
    }),
  );
  return mark;
};

export const recordingsAreHeardAs = (mark: string, transcript: string) =>
  addScript({
    provider: 'transcribe',
    when: mark,
    reply: { kind: 'output', output: transcript },
  });
