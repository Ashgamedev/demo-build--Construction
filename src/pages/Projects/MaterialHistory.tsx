/**
 * Every count and every move of material at one place - the full list behind the
 * latest five shown on the site (and on the company store). A list that grows
 * for the life of a job lives on its own page, never stacked under other lists.
 */
import { useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useMaterialStore } from '../../store/materialStore';
import { useProjectStore } from '../../store/projectStore';
import { MaterialHistoryLine } from '../../components/SiteMaterials';
import { STORE_ID, STORE_NAME } from '../../lib/siteMaterials';
import { PageTitle } from '../../ui';

export function MaterialHistory({ store = false }: { store?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const place = store ? STORE_ID : id || '';
  const { transfers, counts, loading, error, subscribe, voidCount, voidTransfer } = useMaterialStore();
  const { projects, subscribeProjects } = useProjectStore();

  useEffect(() => {
    const unsubs = [subscribe(), subscribeProjects()];
    return () => unsubs.forEach((u) => u());
  }, [subscribe, subscribeProjects]);

  const nameOf = (pid: string) => (pid === STORE_ID ? STORE_NAME : projects.find((p) => p.id === pid)?.title || 'Another site');
  const back = store ? '/products' : `/projects/${place}?tab=materials`;

  const history = useMemo(() => {
    const items = [
      ...counts.filter((c) => c.projectId === place).map((c) => ({ kind: 'count' as const, date: c.date, made: c.createdAt, c })),
      ...transfers.filter((t) => t.fromSite === place || t.toSite === place).map((t) => ({ kind: 'move' as const, date: t.date, made: t.createdAt, t })),
    ];
    return items.sort((a, b) => b.date - a.date || (Number(b.made) || 0) - (Number(a.made) || 0));
  }, [counts, transfers, place]);

  return (
    <div className="space-y-4 pb-20">
      <PageTitle
        title="Counts and moves"
        subtitle={`${nameOf(place)} · ${history.length} ${history.length === 1 ? 'entry' : 'entries'}, newest first`}
        backTo={back}
      />

      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded">Could not read the materials: {error}</div>}

      <div className="bg-white rounded-lg shadow border border-gray-200">
        {loading && history.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
        ) : history.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">Nothing has been counted or moved here yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {history.map((h) => (
              <MaterialHistoryLine
                key={h.kind + (h.kind === 'count' ? h.c.id : h.t.id)}
                item={h}
                place={place}
                nameOf={nameOf}
                onVoidCount={voidCount}
                onVoidTransfer={voidTransfer}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
