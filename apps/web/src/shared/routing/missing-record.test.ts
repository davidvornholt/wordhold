import { describe, expect, it } from 'bun:test';
import { isNotFound } from '@tanstack/react-router';
import { NotOwnedError } from '../auth/ownership';
import { notFoundOnMissingRecord } from './missing-record';

const thrownBy = (error: unknown): unknown => {
  try {
    notFoundOnMissingRecord(error);
    return null;
  } catch (cause) {
    return cause;
  }
};

describe('notFoundOnMissingRecord', () => {
  it('turns a record that is missing or someone else’s into not found', () => {
    // On the server the loader sees the error itself; in the browser only an
    // Error with its message arrives.
    expect(
      isNotFound(thrownBy(new NotOwnedError({ message: 'Nicht gefunden.' }))),
    ).toBe(true);
    expect(isNotFound(thrownBy(new Error('Nicht gefunden.')))).toBe(true);
    expect(isNotFound(thrownBy(new Error('Import nicht gefunden.')))).toBe(
      true,
    );
  });

  it('leaves other failures to the error page', () => {
    expect(thrownBy(new Error('Datenbank nicht erreichbar.'))).toBeNull();
    expect(thrownBy('Nicht gefunden.')).toBeNull();
  });

  // Every page below these folders shows someone's own records, so a page
  // that loads data without the handler answers a foreign one with a 500.
  it('handles the loader failures of every page that reads owned records', async () => {
    const routes = new globalThis.Bun.Glob('{courses,imports,pages}/**/*.tsx');
    const unhandled: Array<string> = [];
    for await (const path of routes.scan(`${import.meta.dir}/../../routes`)) {
      const source = await globalThis.Bun.file(
        `${import.meta.dir}/../../routes/${path}`,
      ).text();
      if (
        source.includes('loader:') &&
        !source.includes('onError: notFoundOnMissingRecord')
      ) {
        unhandled.push(path);
      }
    }
    expect(unhandled).toEqual([]);
  });
});
