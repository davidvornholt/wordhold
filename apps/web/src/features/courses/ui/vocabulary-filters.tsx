import type { CourseNouns } from '../../../shared/directions';
import { fieldClass } from '../../../shared/ui/field-styles';
import type { VocabularyFilter } from '../schemas/vocabulary-search';

// A book or unit id with the label it is listed under.
export type PlaceOption = readonly [string, string];

type PlaceSelect = {
  readonly value: string;
  readonly options: ReadonlyArray<PlaceOption>;
  readonly onChange: (value: string) => void;
};

type VocabularyFiltersProps = {
  readonly query: string;
  readonly filter: VocabularyFilter;
  readonly nouns: CourseNouns;
  // Whether the course's words can be listed by their spelling pitfalls.
  readonly pitfalls: boolean;
  readonly onQueryChange: (value: string) => void;
  readonly onFilterChange: (value: VocabularyFilter) => void;
  // A book's or unit's own vocabulary view has nothing to switch, so it omits
  // this.
  readonly placeSelect?: PlaceSelect;
};

export const VocabularyFilters = ({
  query,
  filter,
  nouns,
  pitfalls,
  onQueryChange,
  onFilterChange,
  placeSelect,
}: VocabularyFiltersProps) => (
  <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:items-end sm:gap-x-10">
    <label className="col-span-2 flex flex-col sm:max-w-md sm:flex-1">
      <span className="eyebrow">{nouns.singular} suchen</span>
      <input
        className={fieldClass}
        onChange={(event) => onQueryChange(event.target.value)}
        type="search"
        value={query}
      />
    </label>
    <label className="flex min-w-0 flex-col sm:w-52">
      <span className="eyebrow">Anzeigen</span>
      <select
        className={fieldClass}
        onChange={(event) =>
          onFilterChange(event.target.value as VocabularyFilter)
        }
        value={filter}
      >
        <option value="all">Alle</option>
        <option value="due">Jetzt fällig</option>
        <option value="first-reviews">Erste Abfrage</option>
        <option value="difficult">Schwierig</option>
        {pitfalls ? <option value="pitfalls">Mit Stolperstellen</option> : null}
      </select>
    </label>
    {placeSelect === undefined ? null : (
      <label className="flex min-w-0 flex-col sm:w-72">
        <span className="eyebrow">Buch oder Einheit</span>
        <select
          className={fieldClass}
          onChange={(event) => placeSelect.onChange(event.target.value)}
          value={placeSelect.value}
        >
          <option value="all">Alle</option>
          {placeSelect.options.map(([placeId, label]) => (
            <option key={placeId} value={placeId}>
              {label}
            </option>
          ))}
        </select>
      </label>
    )}
  </div>
);
