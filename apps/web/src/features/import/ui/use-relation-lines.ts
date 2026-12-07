import { useCallback, useRef, useState } from 'react';
import { relationKinds } from '../../../shared/vocabulary/related-words';
import type { DraftEntry } from './entry-row';

// Synonyms and antonyms are rare on a vocabulary page, so their lines stay
// folded away until a row has some or the learner asks for them.
export const useRelationLines = (entry: DraftEntry) => {
  const hasRelations = relationKinds.some((kind) => (entry[kind] ?? '') !== '');
  // Once open, the lines stay: clearing them must not pull the field away
  // from under the cursor.
  const [opened, setOpened] = useState(hasRelations);
  const openedByToggleRef = useRef(false);
  const focusOpened = useCallback((field: HTMLInputElement | null) => {
    if (field !== null && openedByToggleRef.current) {
      openedByToggleRef.current = false;
      field.focus();
    }
  }, []);
  return {
    shown: hasRelations || opened,
    focusOpened,
    open: () => {
      openedByToggleRef.current = true;
      setOpened(true);
    },
  };
};

export type RelationLines = ReturnType<typeof useRelationLines>;
