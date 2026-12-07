import { mkdir, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import type { ExtractedEntryData } from '@wordhold/ai/extraction/schema';
import { productionModelId } from '@wordhold/ai/providers/anthropic';
import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import { pageRepositoryLive } from '../src/features/import/services/page-repository-live';
import type { PageReading } from '../src/features/import/services/repository';
import type {
  SampleCourse,
  SampleUnit,
} from '../src/features/sample-data/content/sample-models';
import { browserDataDir } from './server-address';

// Photographed pages for the capture, stack and recovery journeys: a PNG of
// a ruled sheet with lines of ink, and the text the model request for it
// holds, so a journey can script what the model reads from its own photo.

const pngChunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
};

const paper = 248;
const ink = 40;
const wordWidth = 16;

// An opaque RGB PNG, portrait like a textbook page. Every journey's photo
// has its own size, which tells their model requests apart (see readingKey).
export const pagePhoto = (width: number, height: number): Buffer => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const rows = Array.from({ length: height }, (_, y) => {
    const row = Buffer.alloc(1 + width * 3);
    const inkedLine = y > 60 && y % 28 >= 22;
    for (let x = 0; x < width; x += 1) {
      const word =
        x > 40 && x < width - 40 && Math.floor(x / wordWidth) % 5 !== 0;
      const shade = inkedLine && word ? ink : paper;
      row[1 + x * 3] = shade;
      row[2 + x * 3] = shade;
      row[3 + x * 3] = shade - 8;
    }
    return row;
  });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

// The text a model request for a photo of this size holds. The server sends
// the model each photo re-encoded as a lossy WebP (packages/ai/src/extraction/
// page-image.ts), so the uploaded bytes never reach the request. The WebP's
// frame header does: the start code's last two bytes, then the width and the
// height as 16-bit little-endian numbers, at bytes 24 to 29 of the file,
// which base64 turns into eight characters of their own. Photos stay under
// the 2576-pixel edge, so the server keeps their size.
export const readingKey = (width: number, height: number): string => {
  const frame = Buffer.from([0x01, 0x2a, 0, 0, 0, 0]);
  frame.writeUInt16LE(width, 2);
  frame.writeUInt16LE(height, 4);
  return frame.toString('base64');
};

// A line the model read, with the sure confidence most lines get.
export const readEntry = (
  targetText: string,
  nativeText: string,
  confidence = 0.95,
): ExtractedEntryData => ({ targetText, nativeText, confidence });

export const courseIdOf = (ownerId: string, courseName: string) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const [course] = yield* sql<{ readonly id: string }>`
      select id from courses
      where owner_id = ${ownerId} and name = ${courseName}`;
    if (course === undefined) {
      return yield* Effect.die(`No course named ${courseName}.`);
    }
    return course.id;
  });

export type StoredPage = {
  // What the model read, or null for a page whose reading failed.
  readonly reading: PageReading | null;
  // Imported on this date, or null while the page waits to be checked.
  readonly verifiedAt?: Date | null;
  // The words of the course this page brought in.
  readonly entries?: ReadonlyArray<string>;
  // The photo's size, which a journey that has the page read again scripts
  // the reading by. Pages that are not read again share a default.
  readonly photo?: { readonly width: number; readonly height: number };
};

// One photographed batch, uploaded and read as the capture screen leaves it,
// written with the app's own page repository. Each page's photo goes where
// the server keeps it.
export const writeImportSession = (input: {
  readonly courseId: string;
  readonly capturedAt: Date;
  readonly pages: ReadonlyArray<StoredPage>;
}) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const repository = pageRepositoryLive(sql);
    const sessionId = crypto.randomUUID();
    const pageIds: Array<string> = [];
    for (const [position, page] of input.pages.entries()) {
      const id = crypto.randomUUID();
      const imagePath = `pages/${id}.png`;
      yield* repository.insertPage({
        id,
        courseId: input.courseId,
        importSessionId: sessionId,
        importPosition: position,
        importExpectedCount: input.pages.length,
        imagePath,
      });
      yield* Effect.promise(async () => {
        await mkdir(`${browserDataDir}/pages`, { recursive: true });
        await writeFile(
          `${browserDataDir}/${imagePath}`,
          pagePhoto(page.photo?.width ?? 400, page.photo?.height ?? 560),
        );
      });
      if (page.reading !== null) {
        yield* repository.saveExtractionIfPending(id, page.reading);
      }
      yield* sql`update pages set captured_at = ${input.capturedAt},
          status = ${(page.verifiedAt ?? null) === null ? 'awaiting_verification' : 'verified'}::page_status,
          verified_at = ${page.verifiedAt ?? null}
        where id = ${id}`;
      if (page.entries !== undefined) {
        yield* sql`update entries set page_id = ${id}
          where course_id = ${input.courseId}
            and target_text = any(${page.entries}::text[])`;
      }
      pageIds.push(id);
    }
    return { sessionId, pageIds };
  });

// A reading of a vocabulary page, as the model returns it.
export const vocabularyReading = (
  entries: ReadonlyArray<ExtractedEntryData>,
): PageReading => ({
  page: { entries, overallConfidence: 0.9 },
  modelId: productionModelId,
});

// The language course the journeys photograph pages for.
export const englishCourse = (
  units: ReadonlyArray<SampleUnit>,
): SampleCourse => ({
  kind: 'language',
  name: 'English A2',
  targetLanguage: 'en',
  practisesRelatedWords: false,
  books: [{ name: 'Green Line 3', units, words: [] }],
});
