import { findStudySelection } from '../../../features/practice/services/study-selection-server-fns';
import type { StudySelectionInfo } from '../../../features/practice/services/study-selection-store';
import type { VocabularySelectionData } from '../../../shared/session/vocabulary-selection';

// Words picked by hand are saved as a study selection, which the search
// names. Undefined when it names none, and null when that selection no longer
// exists or none of its words is left, so it selects nothing.
export const savedSelection = async (
  courseId: string,
  selectionId: string | undefined,
): Promise<
  | ({
      readonly selection: VocabularySelectionData;
    } & StudySelectionInfo)
  | null
  | undefined
> => {
  if (selectionId === undefined) {
    return undefined;
  }
  const found = await findStudySelection({ data: { courseId, selectionId } });
  return found === null ? null : { selection: { selectionId }, ...found };
};
