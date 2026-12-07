import { type Stood, whereStands } from '../letters/rise';

// Where the words on a shelf of done words (WordShelf) stand now, by word,
// so that the screen that follows can let them rise from there.
export const shelfPlaces = (
  list: HTMLElement | null,
): ReadonlyMap<string, Stood> =>
  new Map(
    [...(list?.querySelectorAll<HTMLElement>('[data-shelf-word]') ?? [])].map(
      (word) => [word.dataset.shelfWord ?? '', whereStands(word)],
    ),
  );
