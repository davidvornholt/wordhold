import { describe, expect, it } from 'bun:test';
import { untrackedAiUsage } from '@wordhold/ai/testing/usage';
import { Tts } from '@wordhold/ai/tts';
import { Effect, Option, Result } from 'effect';
import { Storage } from '../../../shared/storage/server';
import { makeStorage } from '../../../shared/testing/storage';
import { PageReviewOrderError } from '../errors/page-review-order-error';
import { AudioGenerationStore } from './audio-generation-store';
import { importVerifiedPage } from './import-page';
import { ImportRepository } from './repository';
import {
  makeAudioGenerationStore,
  makeImportRepository,
} from './test-services';

const earlierPageId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const currentPageId = 'd9428888-122b-41e1-b85c-61cd3cbb3210';

const importCurrentPage = (repository: ImportRepository['Service']) =>
  Effect.runPromise(
    importVerifiedPage({
      pageId: currentPageId,
      book: { kind: 'new', name: 'Green Line 3' },
      entries: [
        {
          unit: { kind: 'new', name: 'Unité 1' },
          targetText: 'mémoire',
          nativeText: 'Erinnerung',
        },
      ],
    }).pipe(
      Effect.provideService(ImportRepository, repository),
      Effect.provideService(AudioGenerationStore, makeAudioGenerationStore()),
      Effect.provideService(Storage, makeStorage()),
      Effect.provideService(
        Tts,
        Tts.of({ synthesize: () => Effect.die(new Error('unexpected TTS')) }),
      ),
      Effect.result,
      Effect.provide(untrackedAiUsage),
    ),
  );

describe('import page order', () => {
  it('rejects a later page while an earlier page remains unchecked', async () => {
    let verified = false;
    const repository = makeImportRepository({
      getImportSession: () =>
        Effect.succeed({
          id: 'd9428888-122b-41e1-b85c-61cd3cbb3213',
          courseId: 'd9428888-122b-41e1-b85c-61cd3cbb3211',
          courseName: 'Französisch',
          capturedAt: new Date(0),
          expectedPageCount: 2,
          isComplete: true,
          reviewOrder: 'scan',
          pages: [
            {
              id: earlierPageId,
              pageNumber: null,
              position: 0,
              status: 'awaiting_verification',
              extractionReady: true,
            },
            {
              id: currentPageId,
              pageNumber: null,
              position: 1,
              status: 'awaiting_verification',
              extractionReady: true,
            },
          ],
        }),
      verifyPage: () =>
        Effect.sync(() => {
          verified = true;
          return [];
        }),
    });

    const result = await importCurrentPage(repository);

    expect(Option.getOrUndefined(Result.getFailure(result))).toBeInstanceOf(
      PageReviewOrderError,
    );
    expect(verified).toBe(false);
  });

  it('rejects a page until every expected upload has arrived', async () => {
    let verified = false;
    const repository = makeImportRepository({
      getImportSession: () =>
        Effect.succeed({
          id: 'd9428888-122b-41e1-b85c-61cd3cbb3213',
          courseId: 'd9428888-122b-41e1-b85c-61cd3cbb3211',
          courseName: 'Französisch',
          capturedAt: new Date(0),
          expectedPageCount: 2,
          isComplete: false,
          reviewOrder: 'scan',
          pages: [
            {
              id: currentPageId,
              pageNumber: null,
              position: 0,
              status: 'awaiting_verification',
              extractionReady: true,
            },
          ],
        }),
      verifyPage: () =>
        Effect.sync(() => {
          verified = true;
          return [];
        }),
    });

    const result = await importCurrentPage(repository);

    expect(Option.getOrUndefined(Result.getFailure(result))).toBeInstanceOf(
      PageReviewOrderError,
    );
    expect(verified).toBe(false);
  });
});
