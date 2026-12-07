import type { AiOperation } from '@wordhold/ai/usage';
import { zonedDateFormat } from '../../../shared/dates/zoned-format';
import type { Person, UsageRow } from './people-models';

const day = zonedDateFormat({
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dayAndTime = zonedDateFormat({
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

export const personStatus = (person: Person): string => {
  if (person.admin) {
    return 'Administrator';
  }
  if (!person.enabled) {
    return 'Gesperrt';
  }
  return person.registered ? 'Aktiv' : 'Wartet auf die Einrichtung';
};

export const lastActive = (
  person: Pick<Person, 'lastActiveAt'>,
  timeZone: string,
): string =>
  person.lastActiveAt === null
    ? 'Noch nie angemeldet'
    : `Zuletzt aktiv am ${day(timeZone).format(person.lastActiveAt)}`;

export const codeExpiry = (expiresAt: Date, timeZone: string): string =>
  `${dayAndTime(timeZone).format(expiresAt)} Uhr`;

export const codeStatus = (
  code: NonNullable<Person['code']>,
  timeZone: string,
): string =>
  `${code.kind === 'recovery' ? 'Wiederherstellungscode' : 'Einladung'} gültig bis ${codeExpiry(code.expiresAt, timeZone)}`;

const operationLabels: Readonly<Record<AiOperation, string>> = {
  'page-extraction': 'Seiten auslesen',
  'notes-extraction': 'Notizen auslesen',
  'answer-grading': 'Antworten bewerten',
  'definition-grading': 'Definitionen bewerten',
  'definition-key-points': 'Kernpunkte ableiten',
  'definition-suggestion': 'Definitionen vorschlagen',
  'sentence-grading': 'Sätze bewerten',
  'example-generation': 'Beispielsätze schreiben',
  'example-translation': 'Beispielsätze übersetzen',
  'word-translation': 'Wörter übersetzen',
  'word-relations': 'Synonyme und Gegenteile vorschlagen',
  'spelling-pitfalls': 'Stolperstellen finden',
  speech: 'Vorlesen',
  transcription: 'Diktate erkennen',
};

const isOperation = (operation: string): operation is AiOperation =>
  Object.hasOwn(operationLabels, operation);

// The column stores plain text, so an unknown name is shown as stored.
export const operationLabel = (operation: string): string =>
  isOperation(operation) ? operationLabels[operation] : operation;

export const deletedPersonName = 'Gelöschte Konten';

export type PersonCosts = {
  readonly key: string;
  readonly name: string;
  readonly requests: number;
  readonly unknownCost: number;
  readonly estimatedUsd: number;
};

// One line per person, ordered like the rows, with deleted accounts last.
export const costsPerPerson = (
  rows: ReadonlyArray<UsageRow>,
): ReadonlyArray<PersonCosts> => {
  const totals = new Map<string, PersonCosts>();
  for (const row of rows) {
    const key = row.userId ?? 'deleted';
    const current = totals.get(key) ?? {
      key,
      name: row.name ?? deletedPersonName,
      requests: 0,
      unknownCost: 0,
      estimatedUsd: 0,
    };
    totals.set(key, {
      ...current,
      requests: current.requests + row.requests,
      unknownCost: current.unknownCost + row.unknownCost,
      estimatedUsd: current.estimatedUsd + row.estimatedUsd,
    });
  }
  return [...totals.values()];
};

const usd = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'USD',
});

const CENT = 0.01;

// An estimate is given to the cent, as a bill is. What rounds to no cent
// but did cost something is said to cost less than one, since "0,00 $"
// would read as free.
export const formatUsd = (amount: number): string =>
  amount > 0 && amount < CENT / 2
    ? `<\u00a0${usd.format(CENT)}`
    : usd.format(amount);
