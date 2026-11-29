/**
 * The pieces every one of a site's full-list pages shares: the title (in the top bar, with
 * Back to the right tab of the site) and the filter bar (search, dates).
 *
 * Ashwath, 18 Nov 2026: after five entries a list on the site shows "View full
 * list", which "opens into a new page of its own" - instead of every list stacked
 * congested on the Money tab. Shree Radhe style 26 Nov 2026 (REDESIGN-PLAN.md).
 */
import { X } from 'lucide-react';
import { emptyListFilters, isFiltered, presetRange, type ListFilterState, type RangePreset } from '../lib/listFilters';
import { PageTitle, SearchBox, Chips, Field, inputClass } from '../ui';

export function SiteListHeader({ siteId, siteName, tab, title, subtitle }: {
  siteId: string;
  siteName?: string;
  /** The site tab the Back arrow returns to. */
  tab: 'finances' | 'labour' | 'materials';
  title: string;
  subtitle?: string;
}) {
  return (
    <PageTitle
      title={title}
      subtitle={(siteName || 'Site') + (subtitle ? ' · ' + subtitle : '')}
      backTo={`/projects/${siteId}?tab=${tab}`}
    />
  );
}

const CHIPS: { value: RangePreset; label: string }[] = [
  { value: 'all', label: 'All dates' },
  { value: 'month', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'year', label: 'This year' },
];

export function SiteListFilters({ value, onChange, searchPlaceholder, children }: {
  value: ListFilterState;
  onChange: (next: ListFilterState) => void;
  searchPlaceholder: string;
  /** Extra filters for this list (a category, a kind). */
  children?: React.ReactNode;
}) {
  const set = (patch: Partial<ListFilterState>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-3" data-testid="site-list-filters">
      <SearchBox value={value.search} onChange={(search) => set({ search })} placeholder={searchPlaceholder} ariaLabel="Search" />
      <Chips
        label="Dates"
        value={value.preset}
        onChange={(preset) => set({ preset, ...presetRange(preset) })}
        options={CHIPS}
      />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-3">
        <Field label="From" className="min-w-0 sm:w-44">
          <input type="date" value={value.from} max={value.to || undefined}
            onChange={(e) => set({ preset: 'custom', from: e.target.value })}
            className={inputClass} />
        </Field>
        <Field label="To" className="min-w-0 sm:w-44">
          <input type="date" value={value.to} min={value.from || undefined}
            onChange={(e) => set({ preset: 'custom', to: e.target.value })}
            className={inputClass} />
        </Field>
        {children}
      </div>
      {isFiltered(value) && (
        <button type="button" onClick={() => onChange(emptyListFilters)}
          className="inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-accent-ink hover:underline">
          <X className="w-4 h-4" /> Clear filters
        </button>
      )}
    </div>
  );
}
