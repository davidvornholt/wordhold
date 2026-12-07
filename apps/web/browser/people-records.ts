import { Database } from '@wordhold/db/client';
import { Effect } from 'effect';
import type { SampleCourse } from '../src/features/sample-data/content/sample-models';
import { writeSampleCourse } from '../src/features/sample-data/services/sample-course-writer';
import { browserTimeZone } from './server-address';

// The people page lists everyone in the database the whole suite shares, so
// each person these journeys look for has a name no other test gives.
export const uniqueName = (name: string): string =>
  `${name} ${crypto.randomUUID().slice(0, 6)}`;

const day = 86_400_000;

// A member who never signs in during the test, with their courses, written
// as the journeys' sign-up writes one. Only the administrator looks at them.
export const writeMember = (
  name: string,
  courses: ReadonlyArray<SampleCourse>,
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const userId = crypto.randomUUID();
    const now = new Date();
    yield* sql`insert into "user" (id, name, email, created_at, updated_at)
      values (${userId}, ${name}, ${`${userId}@browser.test`}, ${now}, ${now})`;
    yield* sql`insert into members (user_id, name, admin, enabled, created_at)
      values (${userId}, ${name}, false, true, ${now})`;
    for (const [index, course] of courses.entries()) {
      yield* writeSampleCourse(sql, {
        ownerId: userId,
        course,
        createdAt: new Date(now.getTime() - (60 - index) * 60_000),
        clock: { now, timeZone: browserTimeZone },
      });
    }
    return userId;
  });

export type PaidRequest = {
  readonly daysAgo: number;
  readonly operation: string;
  readonly provider: 'anthropic' | 'polly';
  readonly model: string;
  // What the request is estimated to have cost, in dollars.
  readonly usd: string;
};

// Requests to the AI providers that were paid for the member, as the usage
// ledger settles them.
export const writePaidRequests = (
  userId: string,
  requests: ReadonlyArray<PaidRequest>,
) =>
  Effect.gen(function* () {
    const sql = yield* Database;
    const now = Date.now();
    for (const request of requests) {
      yield* sql`insert into ai_usage (user_id, operation, provider, model,
          status, estimated_usd, created_at)
        values (${userId}, ${request.operation}, ${request.provider},
          ${request.model}, 'succeeded', ${request.usd}::numeric,
          ${new Date(now - request.daysAgo * day)})`;
    }
  });
