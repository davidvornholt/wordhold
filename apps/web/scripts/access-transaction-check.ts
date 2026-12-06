import { sql } from 'drizzle-orm';
import {
  authDb,
  withAccessTransaction,
} from '../src/shared/auth/access-transaction';
import { db } from '../src/shared/db/server';

// Checks that a query outside a transaction is answered while one access
// transaction is open and a second one waits for it. auth-handler's
// integration test runs this against a temporary database.

// How long a query that should take milliseconds may take before it counts
// as stuck.
const patienceMilliseconds = 5000;
const keep = () => true;

const firstBegan = Promise.withResolvers<void>();
const firstMayEnd = Promise.withResolvers<void>();
const first = withAccessTransaction(async () => {
  firstBegan.resolve();
  await firstMayEnd.promise;
  return 'first';
}, keep);
await firstBegan.promise;

let secondBegan = false;
const second = withAccessTransaction(() => {
  secondBegan = true;
  return Promise.resolve('second');
}, keep);

// The timer is cleared once the query answers, so a passing run does not
// stay alive until it would have fired.
const outOfPatience = Promise.withResolvers<boolean>();
const patience = setTimeout(
  () => outOfPatience.resolve(false),
  patienceMilliseconds,
);
const answered = await Promise.race([
  authDb.execute(sql`select 1`).then(() => true),
  outOfPatience.promise,
]);
clearTimeout(patience);
const secondBeganBeforeFirstEnded = secondBegan;

// The first transaction ends before the checks below throw, so a failing run
// still closes its connections.
firstMayEnd.resolve();
const results = await Promise.all([first, second]);
await db.$client.end();

if (!answered) {
  throw new Error(
    'A query outside a transaction waited for the open access transaction.',
  );
}
if (secondBeganBeforeFirstEnded) {
  throw new Error('Two access transactions ran at once.');
}
if (results.join() !== 'first,second') {
  throw new Error(`The access transactions answered ${results.join()}.`);
}
