// One lock per entry for generating its pronunciation, so a page retry and an
// unchanged save never both call the speech provider for the same word.
export const entryAudioLockKey = (entryId: string): string =>
  `wordhold:entry-audio:${entryId}`;
