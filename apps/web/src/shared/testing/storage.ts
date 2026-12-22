import { Effect } from 'effect';
import { Storage, type StorageShape } from '../storage/server';

export const makeStorage = (overrides: Partial<StorageShape> = {}) =>
  Storage.of({
    write: () => Effect.void,
    writeIfAbsent: () => Effect.void,
    read: () => Effect.succeed(new Uint8Array()),
    remove: () => Effect.void,
    reconcile: () => Effect.succeed([]),
    ...overrides,
  });
