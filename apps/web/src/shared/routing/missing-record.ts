import { notFound } from '@tanstack/react-router';

// A server function names a record it can't find, or one that belongs to
// someone else, in a message ending in "nicht gefunden." The message is all
// that reaches the browser, so it is what identifies the failure there.
export const isMissingRecordError = (error: unknown): boolean =>
  error instanceof Error &&
  error.message.toLowerCase().endsWith('nicht gefunden.');

// The `onError` of a route whose loader reads someone's records: a missing or
// foreign one answers 404 with the not-found page instead of an error 500.
export const notFoundOnMissingRecord = (error: unknown): void => {
  if (isMissingRecordError(error)) {
    throw notFound();
  }
};
