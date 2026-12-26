import { describe, expect, it } from 'bun:test';
import { Effect, Layer } from 'effect';
import { DashboardService } from './dashboard-service';
import { DashboardStore } from './dashboard-store';

describe('DashboardService', () => {
  it('asks the store about the given person only', async () => {
    const askedFor: Array<string> = [];
    const answer =
      <A>(value: A) =>
      (ownerId: string) =>
        Effect.sync(() => {
          askedFor.push(ownerId);
          return value;
        });
    const store = Layer.succeed(DashboardStore, {
      courses: answer([]),
      courseCounts: answer([]),
      fragileEntries: answer([]),
      activityBetween: answer({ answers: 0, cards: 0 }),
      practicedDays: answer([]),
    });
    await Effect.runPromise(
      Effect.flatMap(DashboardService, (service) =>
        service.load('owner', 'Europe/Berlin'),
      ).pipe(Effect.provide(DashboardService.layer.pipe(Layer.provide(store)))),
    );
    expect(askedFor).toEqual(['owner', 'owner', 'owner', 'owner']);
  });
});
