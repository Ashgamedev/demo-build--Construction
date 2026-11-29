import { create } from 'zustand';

/**
 * The site lens. M P Industries works site by site: nearly every money and
 * materials screen opens filtered to one site, with the site switcher at the
 * top. This store holds the currently selected site AND the handful of most
 * recently used sites, so the switcher can stay small even with many sites
 * (see _core/CONVENTIONS.md rule 5: All sites + 3 recently-used + search, never
 * an ever-growing row of pills).
 *
 * 'all' means "every site plus general (non-site) records" — the unfiltered view.
 */
const KEY = 'mp.siteFilter';
const RECENT_KEY = 'mp.recentSites';
const MAX_RECENT = 6;

function load(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode / storage blocked — the lens just won't persist */
  }
}

interface SiteFilterState {
  /** A project (site) id, or 'all'. */
  siteId: string;
  /** Site ids most-recently used, newest first. */
  recentSiteIds: string[];
  setSiteId: (id: string) => void;
  /** Record that a site was used (viewed or had money recorded against it). */
  touchSite: (id: string) => void;
}

function pushRecent(list: string[], id: string): string[] {
  if (!id || id === 'all') return list;
  const next = [id, ...list.filter((x) => x !== id)].slice(0, MAX_RECENT);
  save(RECENT_KEY, JSON.stringify(next));
  return next;
}

export const useSiteFilterStore = create<SiteFilterState>((set, get) => ({
  siteId: load(KEY, 'all'),
  recentSiteIds: loadRecent(),

  setSiteId: (id) => {
    save(KEY, id);
    set({ siteId: id, recentSiteIds: pushRecent(get().recentSiteIds, id) });
  },

  touchSite: (id) => {
    set({ recentSiteIds: pushRecent(get().recentSiteIds, id) });
  },
}));

/** True when a record belonging to `projectId` should show under the current lens. */
export function matchesSite(siteId: string, projectId?: string): boolean {
  if (siteId === 'all') return true;
  return projectId === siteId;
}
