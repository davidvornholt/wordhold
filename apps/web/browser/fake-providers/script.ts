import { fakeProvidersUrl } from '../server-address';

// What the fake provider answers to requests whose body contains `when`.
// The latest script that matches wins.
export type ProviderScript = {
  readonly provider: 'anthropic' | 'polly' | 'transcribe';
  readonly when: string;
  readonly delayMs?: number;
  readonly reply:
    | { readonly kind: 'output'; readonly output: unknown }
    | { readonly kind: 'failure'; readonly status: number };
};

const addScript = async (script: ProviderScript): Promise<void> => {
  const response = await fetch(`${fakeProvidersUrl}/scripts`, {
    method: 'POST',
    body: JSON.stringify(script),
  });
  if (!response.ok) {
    throw new Error(`The fake providers refused a script: ${response.status}`);
  }
};

// The model answers a request that mentions `when` with `output`, the object
// the app's schema for that request describes.
export const modelAnswers = (
  when: string,
  output: unknown,
  options: { readonly delayMs?: number } = {},
) =>
  addScript({
    provider: 'anthropic',
    when,
    reply: { kind: 'output', output },
    ...options,
  });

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

// Speech-to-text hears every recording as `transcript`, or fails it. A
// recording carries no text of a journey's own to match, so only one journey
// may dictate.
export const recordingsAreHeardAs = (transcript: string) =>
  addScript({
    provider: 'transcribe',
    when: '',
    reply: { kind: 'output', output: transcript },
  });

export const recordingsFail = () =>
  addScript({
    provider: 'transcribe',
    when: '',
    reply: { kind: 'failure', status: 400 },
  });
