import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { SentenceSummary } from './sentence-summary';

const stretchShare =
  /data-stretch="(?<stretch>\w+)" style="flex-grow:(?<share>\d+)"/gu;

describe('the bar of a sentence round’s summary', () => {
  it('draws the sentences right at once solid and those right after a mistake broken', () => {
    const markup = renderToStaticMarkup(
      <SentenceSummary
        continueControl={null}
        counts={{
          firstTryCorrect: 3,
          afterRoundCorrect: 1,
          ungraded: 1,
          firstPass: ['correct', 'correct', 'wrong', 'correct', 'ungraded'],
        }}
        emptyReason=""
        renderBackControl={() => <button type="button">Zurück</button>}
      />,
    );
    const shares = Object.fromEntries(
      [...markup.matchAll(stretchShare)].map((match) => [
        match.groups?.stretch,
        Number(match.groups?.share),
      ]),
    );

    // The sentence that could not be checked stays faint.
    expect(shares).toEqual({ done: 3, again: 1, open: 1 });
  });
});
