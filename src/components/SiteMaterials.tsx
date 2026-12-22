/**
 * MATERIALS AT ONE PLACE - a site, or the company store.
 *
 * Ashwath, 13 Nov 2026: a site must show what was bought, what has been used and
 * what is still lying there, and what is left unused must show as money without
 * anybody writing an explanation.
 *
 * Every figure comes from `lib/siteMaterials.ts`. Nobody types daily usage: the
 * staff COUNT WHAT IS LEFT and "used" is worked out. A material that has never
 * been counted says "not counted" - the screen does not guess.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowRightLeft, ClipboardCheck, Loader2, Package, X } from 'lucide-react';
import { useBillStore } from '../store/billStore';
import { useProductStore } from '../store/productStore';
import { useProjectStore } from '../store/projectStore';
import { useReturnStore } from '../store/returnStore';
import { useMaterialStore } from '../store/materialStore';
import {
  availableQty, buildSiteMaterials, placeOf, summariseMaterials, MaterialRow, STORE_ID, STORE_NAME,
} from '../lib/siteMaterials';
import { VoidButton } from './VoidButton';
import { PurchaseModal } from '../pages/Purchases/PurchaseModal';
import { useSiteFilterStore } from '../store/siteFilterStore';
import type { VendorBill } from '../types';
import { SheetFrame } from '../ui/SheetFrame';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const qty = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-IN');
const today = () => format(new Date(), 'yyyy-MM-dd');
/** A date typed into a date box, as the start of that LOCAL day (checklist F8). */
const localDay = (v: string) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

interface Props {
  /** A project id, or STORE_ID. */
  place: string;
  placeName: string;
  /** The job is finished: whatever is left is no longer "in hand", it was not used. */
  closed?: boolean;
  /** Where "View full list" goes. */
  historyHref: string;
  /** Only the latest few moves and counts are shown here. */
  historyLimit?: number;
}

export function SiteMaterials({ place, placeName, closed = false, historyHref, historyLimit = 5 }: Props) {
  const { bills, subscribeBills } = useBillStore();
  const { products, subscribeProducts } = useProductStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { returns, subscribe: subscribeReturns } = useReturnStore();
  const { transfers, counts, error, subscribe, voidCount, voidTransfer } = useMaterialStore();

  const [counting, setCounting] = useState<MaterialRow | 'pick' | null>(null);
  const [moving, setMoving] = useState<MaterialRow | 'pick' | null>(null);
  // An old bill saved as one amount, opened to type in what was on it.
  const [itemising, setItemising] = useState<VendorBill | null>(null);
  const { setSiteId } = useSiteFilterStore();

  useEffect(() => {
    const unsubs = [subscribeBills(), subscribeProducts(), subscribeProjects(), subscribeReturns(), subscribe()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeBills, subscribeProducts, subscribeProjects, subscribeReturns, subscribe]);

  const rows = useMemo(
    () => buildSiteMaterials({ place, bills, products, transfers, counts, returns }),
    [place, bills, products, transfers, counts, returns],
  );
  const tracked = rows.filter((r) => r.linked);
  const untracked = rows.filter((r) => !r.linked);
  // Bills entered as one amount (no itemised list) are in the site's cost but can
  // never appear in this table. Say so, or the table and the Materials tile disagree.
  // Each one gets an "Add the items" button: the client's first purchases were
  // all saved as one amount, so this is how they reach the table (14 Nov 2026).
  const unlisted = useMemo(() => {
    const list = bills
      .filter((b) => placeOf(b.projectId) === place && !(b.lineItems || []).some((li) => li.description?.trim() || li.productId))
      .sort((a, b) => (Number(b.date) || 0) - (Number(a.date) || 0));
    return { list, count: list.length, amount: list.reduce((s, b) => s + (Number(b.amount) || 0), 0) };
  }, [bills, place]);
  const summary = useMemo(() => summariseMaterials(rows), [rows]);

  const nameOf = (id: string) => (id === STORE_ID ? STORE_NAME : projects.find((p) => p.id === id)?.title || 'Another site');

  // What happened here, newest first: counts and moves in one list.
  const history = useMemo(() => {
    const items = [
      ...counts.filter((c) => c.projectId === place).map((c) => ({ kind: 'count' as const, date: c.date, made: c.createdAt, c })),
      ...transfers.filter((t) => t.fromSite === place || t.toSite === place).map((t) => ({ kind: 'move' as const, date: t.date, made: t.createdAt, t })),
    ];
    return items.sort((a, b) => b.date - a.date || (Number(b.made) || 0) - (Number(a.made) || 0));
  }, [counts, transfers, place]);

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200" data-testid="site-materials">
      <div className="px-3 sm:px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <Package className="w-4 h-4 text-navy-500" /> Materials at {placeName}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Count what is left and the rest is worked out. Nothing here is a guess.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setCounting('pick')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium bg-navy-600 text-white hover:bg-navy-700"
            data-testid="materials-count"
          >
            <ClipboardCheck className="w-4 h-4" /> Count what is left
          </button>
          <button
            onClick={() => setMoving('pick')}
            disabled={!tracked.some((r) => availableQty(r) > 0)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40"
            data-testid="materials-move"
          >
            <ArrowRightLeft className="w-4 h-4" /> Move material
          </button>
        </div>
      </div>

      {error && <div className="mx-3 sm:mx-6 mt-3 p-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded">Could not read the materials: {error}</div>}

      {/* The money lying here, in one line. */}
      {(summary.leftValue > 0 || summary.uncounted > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-3 sm:px-6 pt-4">
          {summary.leftValue > 0 && (
            <div className={`rounded-md border p-3 ${closed ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
              <div className={`text-[11px] uppercase tracking-wide font-medium ${closed ? 'text-red-700' : 'text-gray-500'}`}>
                {closed ? 'Not used at the end of this job' : 'Lying here now'}
              </div>
              <div className={`text-xl font-bold ${closed ? 'text-red-700' : 'text-gray-900'}`} data-testid="materials-left-value">
                {inr(summary.leftValue)}
              </div>
              <div className="text-xs text-gray-500">
                {closed ? 'Paid for, counted, never used. Move it to another site or the store to take it off this job.' : 'Counted and still in hand, at what it cost.'}
              </div>
            </div>
          )}
          {summary.uncounted > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
              <div className="text-[11px] uppercase tracking-wide font-medium text-amber-800">Never counted here</div>
              <div className="text-xl font-bold text-amber-900">
                {summary.uncounted} {summary.uncounted === 1 ? 'material' : 'materials'} · {inr(summary.uncountedValue)}
              </div>
              <div className="text-xs text-amber-800">
                {closed ? 'Count them once so this job shows what was really left over.' : 'Bought for or brought to this place. How much is used is unknown until someone counts.'}
              </div>
            </div>
          )}
        </div>
      )}

      {tracked.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-gray-500">
          {unlisted.count > 0
            ? 'No materials listed here yet. Press "Add the items" on a bill below and its materials show up here.'
            : 'No materials here yet. Record a purchase for this ' + (place === STORE_ID ? 'store (leave the site blank)' : 'site') + ' with its items and it shows up here.'}
        </p>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="stack-table w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Material</th>
                <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Bought</th>
                <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Came in</th>
                <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Went out</th>
                <th className="text-right px-3 py-2 font-medium">Used</th>
                <th className="text-right px-3 py-2 font-medium">Left</th>
                <th className="text-right px-3 py-2 font-medium">Value left</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tracked.map((r) => {
                const out = r.movedOutQty + r.returnedQty;
                return (
                  <tr key={r.key} className="hover:bg-slate-50 align-top" data-testid={'material-row-' + r.productId}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-gray-900">{r.name}</div>
                      <div className="text-[11px] text-gray-500">
                        {r.unit || 'no unit'}{r.avgRate > 0 ? ' · ' + inr(r.avgRate) + ' each on average' : ''}
                      </div>
                      <div className="sm:hidden text-[11px] text-gray-600 mt-0.5">
                        {[
                          r.boughtQty > 0 ? 'bought ' + qty(r.boughtQty) : '',
                          r.movedInQty > 0 ? qty(r.movedInQty) + ' came in' : '',
                          r.movedOutQty > 0 ? qty(r.movedOutQty) + ' moved out' : '',
                          r.returnedQty > 0 ? qty(r.returnedQty) + ' to shop' : '',
                        ].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-right whitespace-nowrap">
                      {r.boughtQty > 0 ? <>{qty(r.boughtQty)}<div className="text-[11px] text-gray-500">{inr(r.boughtAmount)}</div></> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-right whitespace-nowrap">
                      {r.movedInQty > 0 ? <>{qty(r.movedInQty)}<div className="text-[11px] text-gray-500">{inr(r.movedInAmount)}</div></> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-right whitespace-nowrap">
                      {out > 0 ? (
                        <>
                          {qty(out)}
                          <div className="text-[11px] text-gray-500">
                            {[r.movedOutQty > 0 ? qty(r.movedOutQty) + ' moved' : '', r.returnedQty > 0 ? qty(r.returnedQty) + ' to shop' : ''].filter(Boolean).join(' · ')}
                          </div>
                        </>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    {r.counted ? (
                      <>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-medium text-gray-900">{qty(r.usedQty || 0)}</td>
                        <td className="px-2 sm:px-3 py-2.5 text-right sm:whitespace-nowrap">
                          <span className={`font-semibold ${(r.leftQty || 0) > 0 ? (closed ? 'text-red-700' : 'text-gray-900') : 'text-green-700'}`}>{qty(r.leftQty || 0)}</span>
                          <div className="text-[11px] text-gray-500">counted {format(r.lastCountDate!, 'dd MMM')}</div>
                          {r.overCount && <div className="text-[11px] text-amber-700">more than was bought — a purchase is missing</div>}
                        </td>
                        <td className={`px-3 py-2.5 text-right whitespace-nowrap font-semibold ${(r.leftValue || 0) > 0 && closed ? 'text-red-700' : 'text-gray-900'}`}>
                          {(r.leftValue || 0) > 0 ? inr(r.leftValue || 0) : <span className="text-gray-300 font-normal">—</span>}
                        </td>
                      </>
                    ) : (
                      <td colSpan={3} className="px-3 py-2.5 text-right">
                        <span className="inline-block text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                          not counted · {qty(r.bookQty)} on the books
                        </span>
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => setCounting(r)} className="block sm:inline text-navy-700 hover:underline text-xs font-medium">Count</button>
                      {availableQty(r) > 0 && (
                        <button onClick={() => setMoving(r)} className="block sm:inline mt-2 sm:mt-0 sm:ml-3 text-navy-700 hover:underline text-xs font-medium">Move</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {untracked.length > 0 && (
        <div className="px-3 sm:px-6 py-3 border-t border-gray-100 text-xs text-gray-500">
          <span className="font-medium text-gray-700">Bought, but not in the Products list</span> (counted as money only):{' '}
          {untracked.map((r) => r.name + ' ' + inr(r.boughtAmount)).join(' · ')}.{' '}
          <Link to="/products" className="text-navy-700 hover:underline">Add them to Products</Link> to track how much is left.
        </div>
      )}

      {unlisted.count > 0 && (
        <div className="border-t border-gray-100" data-testid="materials-unlisted">
          <div className="px-3 sm:px-6 pt-3 pb-1 text-sm">
            <span className="font-medium text-gray-800">{inr(unlisted.amount)} in {unlisted.count} {unlisted.count === 1 ? 'bill' : 'bills'} entered as one amount</span>
            <span className="block text-xs text-gray-500">
              Counted in the cost, but what was on {unlisted.count === 1 ? 'it' : 'them'} is not in this table yet. Add the items from the shop&rsquo;s bill —
              the amount owed to the shop does not change.
            </span>
          </div>
          <ul className="divide-y divide-gray-100 text-sm">
            {unlisted.list.slice(0, 5).map((b) => (
              <li key={b.id} className="px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-gray-900 truncate">{b.vendorName} · {inr(Number(b.amount) || 0)}</div>
                  <div className="text-[11px] text-gray-500 truncate">
                    {b.date ? format(Number(b.date), 'dd MMM yyyy') : 'no date'}{b.description ? ' · ' + b.description : ''}
                  </div>
                </div>
                <button
                  onClick={() => setItemising(b)}
                  data-testid={'add-items-' + b.id}
                  className="shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-md border border-gray-300 text-navy-700 hover:bg-slate-50"
                >
                  Add the items
                </button>
              </li>
            ))}
          </ul>
          {unlisted.count > 5 && (
            <div className="px-3 sm:px-6 py-2">
              <Link
                to="/purchases"
                onClick={() => { if (place !== STORE_ID) setSiteId(place); }}
                className="text-sm text-navy-700 hover:underline font-medium"
              >
                View all {unlisted.count} in Purchases
              </Link>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="border-t border-gray-200">
          <div className="px-3 sm:px-6 py-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-gray-900">Counts and moves</h4>
            {history.length > historyLimit && (
              <Link to={historyHref} className="text-sm text-navy-700 hover:underline font-medium">View full list ({history.length})</Link>
            )}
          </div>
          <ul className="divide-y divide-gray-100 text-sm">
            {history.slice(0, historyLimit).map((h) => (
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
        </div>
      )}

      {itemising && (
        <PurchaseModal editBill={itemising} itemise onClose={() => setItemising(null)} />
      )}

      {counting && (
        <CountModal
          place={place}
          placeName={placeName}
          rows={tracked}
          initial={counting === 'pick' ? undefined : counting}
          onClose={() => setCounting(null)}
        />
      )}
      {moving && (
        <MoveModal
          place={place}
          placeName={placeName}
          rows={tracked}
          initial={moving === 'pick' ? undefined : moving}
          onClose={() => setMoving(null)}
        />
      )}
    </div>
  );
}

type HistoryItem =
  | { kind: 'count'; date: number; c: import('../types').MaterialCount }
  | { kind: 'move'; date: number; t: import('../types').MaterialTransfer };

export function MaterialHistoryLine({ item, place, nameOf, onVoidCount, onVoidTransfer }: {
  item: HistoryItem;
  place: string;
  nameOf: (id: string) => string;
  onVoidCount: (id: string, reason: string) => Promise<void>;
  onVoidTransfer: (id: string, reason: string) => Promise<void>;
}) {
  const rec = item.kind === 'count' ? item.c : item.t;
  const voided = !!rec.voided;
  const unit = rec.unit || '';
  let text: string;
  if (item.kind === 'count') {
    text = 'Counted ' + qty(item.c.quantityLeft) + ' ' + unit + ' of ' + item.c.productName + ' left';
  } else {
    const t = item.t;
    text = t.fromSite === place
      ? 'Moved ' + qty(t.quantity) + ' ' + unit + ' of ' + t.productName + ' to ' + nameOf(t.toSite) + ' (' + inr(t.amount) + ' went with it)'
      : 'Received ' + qty(t.quantity) + ' ' + unit + ' of ' + t.productName + ' from ' + nameOf(t.fromSite) + ' (' + inr(t.amount) + ')';
  }
  return (
    <li className={`px-3 sm:px-6 py-2.5 flex items-start justify-between gap-3 ${voided ? 'bg-gray-50' : ''}`}>
      <div className="min-w-0">
        <div className={voided ? 'line-through text-gray-400' : 'text-gray-900'}>{text}</div>
        <div className="text-[11px] text-gray-500">
          {format(item.date, 'dd MMM yyyy')}{rec.createdByName ? ' · ' + rec.createdByName : ''}{rec.note ? ' · ' + rec.note : ''}
          {voided && <span className="text-red-600 font-medium"> · cancelled{rec.voidReason ? ' — ' + rec.voidReason : ''}</span>}
        </div>
      </div>
      {!voided && (
        <VoidButton
          compact
          what={text + ', ' + format(item.date, 'dd MMM yyyy') + '.'}
          onVoid={(reason) => (item.kind === 'count' ? onVoidCount(item.c.id, reason) : onVoidTransfer(item.t.id, reason))}
        />
      )}
    </li>
  );
}

const field = 'mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm';
const labelCls = 'block text-sm font-medium text-gray-700';

function ModalShell({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">{subtitle}</p>
        {children}
    </SheetFrame>
  );
}

function CountModal({ place, placeName, rows, initial, onClose }: {
  place: string; placeName: string; rows: MaterialRow[]; initial?: MaterialRow; onClose: () => void;
}) {
  const { recordCount } = useMaterialStore();
  const { products } = useProductStore();
  const [productId, setProductId] = useState(initial?.productId || '');
  const [left, setLeft] = useState('');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const row = rows.find((r) => r.productId === productId);
  const product = products.find((p) => p.id === productId);
  // Materials already here first; anything else in the list can still be counted.
  const others = products.filter((p) => p.isActive !== false && !rows.some((r) => r.productId === p.id));
  const n = left === '' ? null : Number(left);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!product) return setError('Choose the material that was counted.');
    if (n === null || Number.isNaN(n) || n < 0) return setError('Enter how much is left - 0 if none.');
    setBusy(true);
    try {
      await recordCount({
        projectId: place, productId: product.id, productName: product.name,
        unit: row?.unit || product.unit, quantityLeft: n, date: localDay(date), note,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Count what is left" subtitle={'At ' + placeName + '. Look, count, type the number.'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls}>Material</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className={field} required data-testid="count-product">
            <option value="">-- Choose --</option>
            {rows.length > 0 && (
              <optgroup label={'At ' + placeName}>
                {rows.map((r) => <option key={r.key} value={r.productId}>{r.name}{r.unit ? ' (' + r.unit + ')' : ''}</option>)}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label="Other products">
                {others.map((p) => <option key={p.id} value={p.id}>{p.name}{p.unit ? ' (' + p.unit + ')' : ''}</option>)}
              </optgroup>
            )}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>How much is left{row?.unit || product?.unit ? ' (' + (row?.unit || product?.unit) + ')' : ''}</label>
            <input type="number" min="0" step="any" value={left} onChange={(e) => setLeft(e.target.value)} className={field} required autoFocus data-testid="count-left" />
          </div>
          <div>
            <label className={labelCls}>Counted on</label>
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={field} required />
          </div>
        </div>
        <div>
          <label className={labelCls}>Note <span className="text-gray-400 font-normal">(optional)</span></label>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className={field} placeholder="e.g. counted by Murugan" />
        </div>

        {/* What this number means, said before saving. */}
        {row && n !== null && !Number.isNaN(n) && n >= 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-sm space-y-1" data-testid="count-preview">
            <div>On the books: <strong>{qty(row.bookQty)} {row.unit}</strong> (came in, less what went out).</div>
            {n <= row.bookQty ? (
              <div>So <strong>{qty(row.bookQty - n)} {row.unit}</strong> has been used, and <strong>{inr(n * row.avgRate)}</strong> is still lying here.</div>
            ) : (
              <div className="text-amber-800">That is more than was ever bought for this place. Save it if it is what you counted - but a purchase has probably not been entered.</div>
            )}
          </div>
        )}

        {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded-md text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={busy} className="px-4 py-2 bg-navy-600 text-white rounded-md text-sm font-medium hover:bg-navy-700 disabled:opacity-50 inline-flex items-center gap-2" data-testid="count-save">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save the count
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function MoveModal({ place, placeName, rows, initial, onClose }: {
  place: string; placeName: string; rows: MaterialRow[]; initial?: MaterialRow; onClose: () => void;
}) {
  const { recordTransfer } = useMaterialStore();
  const { projects } = useProjectStore();
  const movable = rows.filter((r) => availableQty(r) > 0);
  const [productId, setProductId] = useState(initial?.productId || '');
  const [toSite, setToSite] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const row = movable.find((r) => r.productId === productId);
  const available = availableQty(row);
  const n = Number(amount) || 0;
  const destinations = [
    ...(place === STORE_ID ? [] : [{ id: STORE_ID, name: STORE_NAME }]),
    ...projects.filter((p) => p.id !== place && p.status !== 'Cancelled').map((p) => ({ id: p.id, name: p.title })),
  ];
  const toName = destinations.find((d) => d.id === toSite)?.name || '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!row) return setError('Choose the material to move.');
    setBusy(true);
    try {
      await recordTransfer({
        productId: row.productId!, productName: row.name, unit: row.unit,
        fromSite: place, toSite, quantity: n, rate: row.avgRate, available,
        date: localDay(date), note,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Move material" subtitle={'Out of ' + placeName + '. Its cost goes with it.'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls}>Material</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className={field} required data-testid="move-product">
            <option value="">-- Choose --</option>
            {movable.map((r) => (
              <option key={r.key} value={r.productId}>{r.name} — {qty(availableQty(r))} {r.unit} here</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Going to</label>
          <select value={toSite} onChange={(e) => setToSite(e.target.value)} className={field} required data-testid="move-to">
            <option value="">-- Choose --</option>
            {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>How much{row?.unit ? ' (' + row.unit + ')' : ''}</label>
            <input type="number" min="0" step="any" max={available || undefined} value={amount} onChange={(e) => setAmount(e.target.value)} className={field} required data-testid="move-qty" />
            {row && <p className="text-[11px] text-gray-500 mt-1">{qty(available)} {row.unit} can move{row.counted ? '' : ' (not counted yet — by the books)'}.</p>}
          </div>
          <div>
            <label className={labelCls}>Moved on</label>
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={field} required />
          </div>
        </div>
        <div>
          <label className={labelCls}>Note <span className="text-gray-400 font-normal">(optional)</span></label>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className={field} placeholder="e.g. sent by lorry with Ravi" />
        </div>

        {row && n > 0 && toSite && (
          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-sm" data-testid="move-preview">
            <strong>{inr(n * row.avgRate)}</strong> comes off {placeName}&rsquo;s material cost and goes onto {toName}
            {' '}({qty(n)} {row.unit} at {inr(row.avgRate)} each).
          </div>
        )}

        {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded-md text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={busy} className="px-4 py-2 bg-navy-600 text-white rounded-md text-sm font-medium hover:bg-navy-700 disabled:opacity-50 inline-flex items-center gap-2" data-testid="move-save">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Move it
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
