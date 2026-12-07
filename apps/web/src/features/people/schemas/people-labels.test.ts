import { describe, expect, it } from 'bun:test';
import {
  codeStatus,
  costsPerPerson,
  deletedPersonName,
  formatUsd,
  lastActive,
  operationLabel,
  personStatus,
} from './people-labels';
import type { Person, UsageRow } from './people-models';

const person = (overrides: Partial<Person>): Person => ({
  userId: 'anna',
  name: 'Anna',
  admin: false,
  enabled: true,
  registered: true,
  code: null,
  lastActiveAt: null,
  ...overrides,
});

const usageRow = (overrides: Partial<UsageRow>): UsageRow => ({
  userId: 'anna',
  name: 'Anna',
  operation: 'speech',
  provider: 'polly',
  model: 'generative',
  requests: 1,
  failed: 0,
  unknownCost: 0,
  estimatedUsd: 0,
  ...overrides,
});

describe('personStatus', () => {
  it('names the administrator, suspended, active and pending people', () => {
    expect(personStatus(person({ admin: true, enabled: false }))).toBe(
      'Administrator',
    );
    expect(personStatus(person({ enabled: false }))).toBe('Gesperrt');
    expect(personStatus(person({}))).toBe('Aktiv');
    expect(personStatus(person({ registered: false }))).toBe(
      'Wartet auf die Einrichtung',
    );
  });
});

const berlin = 'Europe/Berlin';
// 00:30 on 4 October in Berlin (UTC+2), but still 3 October in UTC.
const justAfterMidnight = new Date('2026-10-03T22:30:00.000Z');

describe('lastActive', () => {
  it('says when the person last used Wordhold, in the owner time zone', () => {
    expect(lastActive({ lastActiveAt: null }, berlin)).toBe(
      'Noch nie angemeldet',
    );
    expect(lastActive({ lastActiveAt: justAfterMidnight }, berlin)).toBe(
      'Zuletzt aktiv am 4. Oktober 2026',
    );
  });
});

describe('codeStatus', () => {
  it('names the kind of code and when it expires, in the owner time zone', () => {
    const expiresAt = justAfterMidnight;

    expect(codeStatus({ kind: 'invitation', expiresAt }, berlin)).toBe(
      'Einladung gültig bis 4. Oktober um 00:30 Uhr',
    );
    expect(codeStatus({ kind: 'recovery', expiresAt }, berlin)).toBe(
      'Wiederherstellungscode gültig bis 4. Oktober um 00:30 Uhr',
    );
  });
});

describe('operationLabel', () => {
  it('describes known operations and shows unknown ones as stored', () => {
    expect(operationLabel('page-extraction')).toBe('Seiten auslesen');
    expect(operationLabel('retired-operation')).toBe('retired-operation');
  });
});

describe('costsPerPerson', () => {
  it('adds up each person in row order and keeps deleted accounts apart', () => {
    expect(
      costsPerPerson([
        usageRow({ requests: 2, estimatedUsd: 0.25 }),
        usageRow({ operation: 'page-extraction', unknownCost: 1 }),
        usageRow({ userId: 'ben', name: 'Ben', estimatedUsd: 0.5 }),
        usageRow({ userId: null, name: null, estimatedUsd: 1 }),
      ]),
    ).toEqual([
      {
        key: 'anna',
        name: 'Anna',
        requests: 3,
        unknownCost: 1,
        estimatedUsd: 0.25,
      },
      {
        key: 'ben',
        name: 'Ben',
        requests: 1,
        unknownCost: 0,
        estimatedUsd: 0.5,
      },
      {
        key: 'deleted',
        name: deletedPersonName,
        requests: 1,
        unknownCost: 0,
        estimatedUsd: 1,
      },
    ]);
  });
});

describe('formatUsd', () => {
  // German currency formatting puts a no-break space before the sign.
  it('gives an amount to the cent', () => {
    expect(formatUsd(2)).toBe('2,00\u00a0$');
    expect(formatUsd(2.7387)).toBe('2,74\u00a0$');
    expect(formatUsd(0.0077)).toBe('0,01\u00a0$');
    expect(formatUsd(0)).toBe('0,00\u00a0$');
  });

  it('says that a cost under half a cent is less than a cent, not nothing', () => {
    expect(formatUsd(0.0012)).toBe('<\u00a00,01\u00a0$');
  });
});
