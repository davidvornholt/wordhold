import { describe, expect, it } from 'bun:test';
import type { SpellingPitfall } from '@wordhold/ai/pitfalls/schema';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OwnerTimeZoneContext } from '../../../shared/dates/owner-time-zone';
import type { FeedbackResult } from '../schemas/practice-models';
import { CardAside, FeedbackExample } from './card-aside';
import { FeedbackPanel } from './feedback-panel';
import {
  type OtherWordingAttempt,
  OtherWordingNotice,
} from './other-wording-notice';

const result: FeedbackResult = {
  graded: true,
  correct: true,
  stored: true,
  revision: 1,
  rating: 3,
  expectedAnswer: 'waiter',
  explanation: null,
  acceptedAsAlternative: false,
  keyPoints: null,
  schedule: {
    advanced: true,
    state: 'review',
    dueAt: new Date('2026-08-30T12:00:00Z'),
  },
  entryKnown: false,
};

const feedbackId = 'feedback';

// Stands in for the line a missed answer is written out on.
const copyLine = <input aria-label="Schreib die Antwort ab" />;

type Shown = {
  readonly retype?: ReactNode;
  readonly skipped?: boolean;
  readonly spellingPitfalls?: ReadonlyArray<SpellingPitfall> | null;
  readonly explanation?: string | null;
};

// The verdict of a word as the card draws it under the line.
const verdict = (
  submittedAnswer: string,
  overrides: Partial<FeedbackResult>,
  { retype = null, skipped = false }: Shown,
) => (
  <FeedbackPanel
    answerLanguage="en"
    busy={false}
    dictated={false}
    id={feedbackId}
    kind="language"
    repeated={false}
    result={{ ...result, ...overrides } as FeedbackResult}
    retype={retype}
    retypeMessage={null}
    skipped={skipped}
    submittedAnswer={submittedAnswer}
    word={null}
  />
);

// What the card draws with the key for the same answer.
const aside = (
  submittedAnswer: string,
  overrides: Partial<FeedbackResult>,
  { retype = null, spellingPitfalls = null }: Shown,
) => (
  <CardAside
    example={null}
    notes={{
      answerLanguage: 'en',
      busy: false,
      id: `${feedbackId}-notes`,
      missed: retype === null ? null : { message: null },
      result: { ...result, ...overrides } as FeedbackResult,
      spellingPitfalls,
      submittedAnswer,
    }}
  />
);

const inZone = (node: ReactNode) =>
  renderToStaticMarkup(
    <OwnerTimeZoneContext value="Europe/Berlin">{node}</OwnerTimeZoneContext>,
  );

// Everything a judged word's card says: the verdict and what stands with
// the key.
const render = (
  submittedAnswer: string,
  overrides: Partial<FeedbackResult> = {},
  shown: Shown = {},
) =>
  inZone(
    <>
      {verdict(submittedAnswer, overrides, shown)}
      {aside(submittedAnswer, overrides, shown)}
    </>,
  );

const heldResult: Partial<FeedbackResult> = {
  schedule: { ...result.schedule, advanced: false },
};

const skippedResult: Partial<FeedbackResult> = {
  correct: false,
  rating: 1,
  schedule: {
    advanced: true,
    state: 'relearning',
    dueAt: new Date('2026-08-30T12:10:00Z'),
  },
};

const pitfall: SpellingPitfall = {
  segments: [
    { text: 'wait', tricky: false },
    { text: 'er', tricky: true },
  ],
  note: 'Am Ende -er, wie bei teacher.',
};

const pendingWrongResult: FeedbackResult = {
  graded: true,
  correct: false,
  stored: false,
  expectedAnswer: 'waiter',
  explanation: null,
  acceptedAsAlternative: false,
  keyPoints: null,
  assessmentId: 'assessment',
};

describe('answer feedback', () => {
  it('does not repeat an expected answer that matches the submission', () => {
    expect(render('  waiter. ')).not.toContain('Im Buch:');
    expect(
      render('hello world', { expectedAnswer: 'hello, world' }),
    ).not.toContain('Im Buch:');
  });

  it('shows the book answer beside a different accepted answer', () => {
    const markup = render('server');
    expect(markup).toContain('Im Buch:');
    expect(markup).not.toContain('Erwartet:');
    expect(render('Waiter')).toContain('Im Buch:');
  });

  it('counts an answer in other words as right and names the book word', () => {
    const markup = render('server', { rating: 2 });
    expect(markup).toContain('>Richtig</span>');
    expect(markup).toContain('Im Buch: ');
    expect(markup).toContain('>waiter</span>');
    expect(markup).not.toContain('Erwartet:');
    expect(markup).not.toContain('als gültige Alternative gespeichert');
  });

  // A missed word is always written out, so the book's word shows once, in
  // the line it is written on, and the verdict names it for screen readers.
  it('names the expected answer of a wrong word once, under the attempt', () => {
    const markup = render('waitor', pendingWrongResult, { retype: copyLine });
    expect(markup).toContain('Deine Antwort: <span lang="en">waitor</span>');
    expect(markup).toContain('Erwartet: <span lang="en">waiter</span>');
    expect(markup).toContain(copyLine.props['aria-label']);
    expect(markup).not.toContain('Im Buch:');
  });

  it('distinguishes an early free exercise from a regular review', () => {
    expect(render('waiter', heldResult)).toContain(
      'Zusätzliche Übung, kommt wie geplant',
    );
    expect(render('waiter')).not.toContain('Zusätzliche Übung');
  });

  it('reveals the solution of a skipped card without judging an attempt', () => {
    const markup = render('', skippedResult, {
      retype: copyLine,
      skipped: true,
    });
    expect(markup).toContain('Nicht gewusst');
    expect(markup).toContain('Erwartet: <span lang="en">waiter</span>');
    expect(markup).not.toContain('Deine Antwort:');
    expect(markup).not.toContain('Als richtig werten');
  });

  it('shows where the word is misspelled after a right answer too', () => {
    const markup = render('waiter', {}, { spellingPitfalls: [pitfall] });
    expect(markup).toContain('Stolperstelle');
    expect(markup).toContain('>er</mark>');
    expect(markup).toContain('Am Ende -er, wie bei teacher.');
  });

  it('leaves out the spelling pitfalls of a word without any', () => {
    expect(render('waiter', {}, { spellingPitfalls: [] })).not.toContain(
      'Stolperstelle',
    );
    expect(render('waiter')).not.toContain('Stolperstelle');
  });
});

const renderNotice = (attempt: Omit<OtherWordingAttempt, 'attempt'>) =>
  renderToStaticMarkup(
    <OtherWordingNotice
      answerLanguage="es"
      attempt={{ ...attempt, attempt: 1 }}
    />,
  );

// The key stands right under the verdict's one row. Whatever says more
// than that would move the key from card to card, so it stands with the key.
describe('what stands between the line and the key', () => {
  const said: Partial<FeedbackResult> = {
    explanation: 'Im Alltag sagt man meist waiter.',
    acceptedAsAlternative: true,
  };

  it('is the verdict of a right word and nothing more', () => {
    const markup = inZone(verdict('server', said, {}));
    expect(markup).toContain('>Richtig</span>');
    expect(markup).not.toContain('Im Buch:');
    expect(markup).not.toContain('Im Alltag sagt man meist waiter.');
    expect(markup).not.toContain('als gültige Alternative gespeichert');
    expect(markup).not.toContain('Stolperstelle');
  });

  it('is the verdict of a missed word without what to do next', () => {
    const markup = inZone(
      verdict('waitor', pendingWrongResult, { retype: copyLine }),
    );
    expect(markup).toContain('Noch nicht sicher');
    expect(markup).not.toContain('Einmal abschreiben');
  });

  it('leaves all of it to what stands with the key', () => {
    const markup = inZone(
      aside('server', said, { spellingPitfalls: [pitfall] }),
    );
    expect(markup).toContain('Im Buch:');
    expect(markup).toContain('Im Alltag sagt man meist waiter.');
    expect(markup).toContain('als gültige Alternative gespeichert');
    expect(markup).toContain('Stolperstelle');
    expect(
      inZone(aside('waitor', pendingWrongResult, { retype: copyLine })),
    ).toContain('Einmal abschreiben, dann geht es weiter.');
  });
});

describe('answer in other wording', () => {
  const answer = 'concentrarse en algo';

  it('asks for another word from the book without naming it', () => {
    const markup = renderNotice({ answer, courseEntry: null });
    expect(markup).toContain(
      'Auch richtig, aber hier ist ein anderes Wort aus dem Buch gesucht.',
    );
    expect(markup).toContain(
      'Deine Antwort: <span lang="es">concentrarse en algo</span>',
    );
    expect(markup).toContain('role="status"');
    expect(markup).not.toContain('Erwartet');
    expect(markup).not.toContain('Vertippt');
    expect(markup).not.toContain('text-destructive');
    expect(markup).not.toContain('text-primary');
  });

  it('names where the course teaches the answer', () => {
    const markup = renderNotice({
      answer,
      courseEntry: {
        text: 'concentrarse (en algo)',
        place: 'U5 Y después del instituto, ¿qué? / ¡Acércate!',
      },
    });
    expect(markup).toContain(
      'Auch richtig, aber hier ist ein anderes Wort gesucht.',
    );
    expect(markup).toContain(
      '‚<span lang="es">concentrarse (en algo)</span>‘ steht in U5 Y después del instituto, ¿qué? / ¡Acércate!</p>',
    );
  });

  it('ends a unit name that does not end a sentence with a period', () => {
    expect(
      renderNotice({
        answer,
        courseEntry: { text: 'concentrarse (en algo)', place: 'U5 Mi futuro' },
      }),
    ).toContain('steht in U5 Mi futuro.</p>');
  });
});

describe('example sentence after an answer', () => {
  // The line that covers a sentence while its word is written belongs to
  // the learning card. Here it would only take room beside the sentence.
  it('shows the sentence without the cover of the learning card', () => {
    const html = renderToStaticMarkup(
      <FeedbackExample
        example={{
          targetText: 'Ask the waiter.',
          nativeText: 'Frag den Kellner.',
          source: 'textbook',
          hasAudio: false,
        }}
        kind="language"
        preparing={false}
        sentence={null}
        targetLanguage="en"
      />,
    );
    expect(html).toContain('Ask the waiter.');
    expect(html).not.toContain('ausgeblendet');
  });
});
