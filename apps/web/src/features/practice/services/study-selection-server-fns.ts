import { createServerFn } from '@tanstack/react-start';
import { PgLive } from '@wordhold/db/client';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { requestMember } from '../../../shared/auth/member-request';
import {
  decodeFindStudySelection,
  decodeSaveStudySelection,
} from '../schemas/study-selection';
import { StudySelectionStore } from './study-selection-store';

const studySelectionRuntime = ManagedRuntime.make(
  StudySelectionStore.live.pipe(Layer.provide(PgLive)),
);

// Sent as a POST, because a test or a selection may hold thousands of words.
export const saveStudySelection = createServerFn({ method: 'POST' })
  .validator(decodeSaveStudySelection)
  .handler(async ({ data }) => {
    await requestMember({ courses: [data.courseId] });
    const selectionId = await studySelectionRuntime.runPromise(
      Effect.flatMap(StudySelectionStore, (store) => store.save(data)),
    );
    if (selectionId === undefined) {
      throw new Error('Diese Wörter gibt es nicht mehr.');
    }
    return { selectionId };
  });

export const findStudySelection = createServerFn()
  .validator(decodeFindStudySelection)
  .handler(async ({ data }) => {
    await requestMember({ courses: [data.courseId] });
    return studySelectionRuntime.runPromise(
      Effect.flatMap(StudySelectionStore, (store) =>
        Effect.map(
          store.find(data.courseId, data.selectionId),
          (info) => info ?? null,
        ),
      ),
    );
  });
