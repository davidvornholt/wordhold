const LONGEST_TEXT = 28;

// A word, term or title as it stands on a shelf of done words: whole where
// it is short, cut off where it runs on.
export const shelfText = (text: string): string => {
  const letters = [...text];
  return letters.length > LONGEST_TEXT
    ? `${letters
        .slice(0, LONGEST_TEXT - 1)
        .join('')
        .trimEnd()}…`
    : text;
};
