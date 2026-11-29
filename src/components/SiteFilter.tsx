import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useProjectStore } from '../store/projectStore';
import { useSiteFilterStore } from '../store/siteFilterStore';

/**
 * The site switcher that sits at the top of every money & materials screen — the
 * default lens, and it follows the user from screen to screen.
 *
 * Built to scale (see _core/CONVENTIONS.md rule 5): it never lists every site as
 * a growing row of pills. It shows only **All sites + up to 3 recently-used
 * sites + a search box**, so it stays small whether the contractor has 3 sites
 * or 30. The office manager uses this on a phone all day.
 */
export function SiteFilter() {
  const { projects, subscribeProjects } = useProjectStore();
  const { siteId, recentSiteIds, setSiteId } = useSiteFilterStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeProjects();
    return () => unsub();
  }, [subscribeProjects]);

  // Close the search dropdown when clicking away.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const activeSites = useMemo(
    () => projects.filter((p) => p.status !== 'Cancelled' && p.status !== 'Completed'),
    [projects]
  );
  const byId = useCallback((id: string) => activeSites.find((p) => p.id === id), [activeSites]);

  // Up to 3 recent sites that still exist, plus the current selection if it
  // isn't already among them — so the chosen site is always visible.
  const recentPills = useMemo(() => {
    const ids: string[] = [];
    if (siteId !== 'all' && byId(siteId)) ids.push(siteId);
    for (const id of recentSiteIds) {
      if (ids.length >= 3) break;
      if (id !== siteId && byId(id)) ids.push(id);
    }
    return ids.slice(0, 3);
  }, [recentSiteIds, siteId, byId]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return activeSites
      .filter((p) => p.title.toLowerCase().includes(q) || (p.siteAddress || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, activeSites]);

  const pick = (id: string) => {
    setSiteId(id);
    setQuery('');
    setOpen(false);
  };

  const pill = (active: boolean) =>
    clsx(
      'shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors whitespace-nowrap',
      active
        ? 'bg-brand-600 text-white border-brand-600'
        : 'bg-white text-gray-600 border-gray-200 hover:border-brand-400 hover:text-brand-700'
    );

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm px-3 py-2" ref={boxRef}>
      <div className="flex items-center gap-2 mb-1.5 text-xs font-medium text-gray-400 uppercase tracking-wide">
        <MapPin className="w-3.5 h-3.5" /> Site
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className={pill(siteId === 'all')} onClick={() => pick('all')}>All sites</button>

        {recentPills.map((id) => (
          <button key={id} className={pill(siteId === id)} onClick={() => pick(id)}>
            {byId(id)?.title}
          </button>
        ))}

        {/* Search — the way to reach any site when there are many. */}
        <div className="relative">
          <div className="flex items-center border border-gray-200 rounded-full px-3 py-1.5 focus-within:border-brand-400">
            <Search className="w-3.5 h-3.5 text-gray-400 mr-1.5 shrink-0" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              placeholder="Search a site…"
              className="text-sm outline-none w-32 sm:w-40 bg-transparent"
            />
            {query && (
              <button onClick={() => { setQuery(''); setOpen(false); }} className="text-gray-400 hover:text-gray-600 ml-1">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {open && query.trim() && (
            <div className="absolute z-30 mt-1 w-64 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg">
              {results.length === 0 ? (
                <div className="px-3 py-3 text-sm text-gray-400">No site matches "{query}".</div>
              ) : (
                results.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => pick(p.id)}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b border-gray-50 last:border-0"
                  >
                    <div className="text-sm font-medium text-gray-900">{p.title}</div>
                    {p.siteAddress && <div className="text-xs text-gray-500 truncate">{p.siteAddress}</div>}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
