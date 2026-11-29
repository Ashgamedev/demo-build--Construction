/**
 * The human name of the currently-selected site, for headings
 * ("Kottar Villa: this week…").
 *
 * Split out of `components/SiteFilter.tsx` on 11 Sep 2026 so that file exports a
 * component and nothing else (react-refresh/only-export-components). Same split
 * as `lib/moneyFilters.ts` + `components/MoneyFilters.tsx`.
 */
import { useProjectStore } from '../store/projectStore';
import { useSiteFilterStore } from '../store/siteFilterStore';

export function useCurrentSiteName(): string {
  const { projects } = useProjectStore();
  const { siteId } = useSiteFilterStore();
  if (siteId === 'all') return 'All sites';
  return projects.find((p) => p.id === siteId)?.title || 'This site';
}
