/**
 * "To Pay Back" — what the men spent for us, and what we still owe them.
 *
 * The client's week: the mason pays the auto for his men, buys tea, hires a
 * mixer. The staff records it here ON THE DAY. On Saturday it is paid along
 * with the wages.
 *
 * Deliberately NOT the expense screen: nothing here has left the business yet.
 *
 * MOVE TO PAYMENTS (27 Nov 2026): Alpha's client typed his company expenses in here
 * (tea, rent, palakai, software ...) under two staff names, so they showed as Rs 72,434
 * "owed" to them. The owner ticks such entries and moves them: each becomes an expense
 * with the same date, site, amount and words (payBackStore.moveToExpenses).
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus, Loader2, AlertTriangle, X, Pencil, Ban, ArrowRightLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Expense } from '../../types';
import { PageTitle, BarAction } from '../../ui';
import { usePayBackStore, owedTo } from '../../store/payBackStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProjectStore } from '../../store/projectStore';
import { PayBack } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export function PayBacks() {
  const { payBacks, loading, error, subscribe, add, edit, voidEntry, moveToExpenses } = usePayBackStore();
  const { user } = useAuthStore();
  const isOwner = user?.role === 'owner';
  // Ticked entries to move to Payments, and the sheet that asks how they were paid.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const [movePaidBy, setMovePaidBy] = useState<Expense['paidBy']>('Owner personally');
  const [moveMethod, setMoveMethod] = useState('Cash');
  const [moveCategory, setMoveCategory] = useState('Other');
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState('');
  const [moved, setMoved] = useState<{ count: number; amount: number } | null>(null);
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { projects, subscribeProjects } = useProjectStore();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PayBack | null>(null);
  // Opened from a site's "Other costs" page with ?person=&site=&status=all, so the
  // line tapped there is in view; opened from the menu, the usual "still owed" list.
  const [params] = useSearchParams();
  const startStatus = params.get('status');
  const [personFilter, setPersonFilter] = useState(params.get('person') || '');
  const [siteFilter, setSiteFilter] = useState(params.get('site') || '');
  const [statusFilter, setStatusFilter] = useState<'owed' | 'paid' | 'all'>(
    startStatus === 'paid' || startStatus === 'all' ? startStatus : 'owed');
  const [formError, setFormError] = useState('');

  const [who, setWho] = useState('');
  const [site, setSite] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [amount, setAmount] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const a = subscribe();
    const b = subscribeWorkforce();
    const c = subscribeProjects();
    return () => { a(); b(); c(); };
  }, [subscribe, subscribeWorkforce, subscribeProjects]);

  const openNew = () => {
    setEditing(null);
    setWho(''); setSite(''); setDate(format(new Date(), 'yyyy-MM-dd'));
    setAmount(''); setReason(''); setFormError('');
    setShowForm(true);
  };

  const openEdit = (p: PayBack) => {
    setEditing(p);
    setWho(p.workforceId);
    setSite(p.projectId || '');
    setDate(format(p.date, 'yyyy-MM-dd'));
    setAmount(p.amount);
    setReason(p.reason);
    setFormError('');
    setShowForm(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      const person = workforce.find(w => w.id === who);
      const project = projects.find(p => p.id === site);
      const payload = {
        workforceId: who,
        workforceName: person?.name || '',
        projectId: site || undefined,
        projectName: project?.title || undefined,
        date: new Date(date).getTime(),
        amount: Number(amount),
        reason,
      };
      if (editing) await edit(editing.id, payload);
      else await add(payload as never);
      setShowForm(false);
    } catch (err) {
      // The real reason on screen - never a bare "failed to save".
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const cancelEntry = async (p: PayBack) => {
    const why = window.prompt('Cancel ' + inr(p.amount) + ' for "' + p.reason + '"?\n\nSay why (kept on the record):');
    if (why === null) return;
    try {
      await voidEntry(p.id, why);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  const rows = useMemo(() => payBacks.filter(p => {
    if (statusFilter !== 'all' && (p.status !== statusFilter || p.voided)) return false;
    if (personFilter && p.workforceId !== personFilter) return false;
    if (siteFilter && p.projectId !== siteFilter) return false;
    return true;
  }), [payBacks, statusFilter, personFilter, siteFilter]);

  const shownTotal = rows.filter(r => !r.voided).reduce((s, r) => s + r.amount, 0);
  const movable = rows.filter(r => !r.voided && r.status === 'owed');
  const pickedRows = movable.filter(r => picked.has(r.id));
  const pickedTotal = pickedRows.reduce((s, r) => s + r.amount, 0);
  const togglePick = (id: string) => setPicked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const doMove = async () => {
    setMoveError('');
    setMoveBusy(true);
    try {
      const count = await moveToExpenses(pickedRows, { paidBy: movePaidBy, paymentMethod: moveMethod, category: moveCategory });
      setMoved({ count, amount: pickedTotal });
      setPicked(new Set());
      setMoving(false);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : String(err));
    } finally {
      setMoveBusy(false);
    }
  };

  // Who is owed what right now - the question asked on a Saturday morning.
  const owedByPerson = useMemo(() => {
    const ids = [...new Set(payBacks.filter(p => p.status === 'owed' && !p.voided).map(p => p.workforceId))];
    return ids
      .map(id => ({
        id,
        name: workforce.find(w => w.id === id)?.name || payBacks.find(p => p.workforceId === id)?.workforceName || 'Unknown',
        amount: owedTo(payBacks, id),
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [payBacks, workforce]);

  const field = 'mt-1 block w-full border border-gray-300 rounded p-2';

  return (
    <div className="space-y-6">
      <PageTitle title="To Pay Back" actions={<BarAction icon={Plus} label="Add what someone spent" onClick={openNew} />} />
      <p className="text-sm text-muted">
        Money the men spent for us — auto, food, mixer rent, small materials. Paid with their wages.
      </p>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {owedByPerson.length > 0 && (
        <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-900 mb-3">Still to pay back</h2>
          <div className="flex flex-wrap gap-2">
            {owedByPerson.map(p => (
              <button
                key={p.id}
                onClick={() => { setPersonFilter(p.id); setStatusFilter('owed'); }}
                className="border border-amber-300 bg-amber-50 text-amber-900 rounded px-3 py-2 text-sm hover:bg-amber-100"
              >
                {p.name} — <strong>{inr(p.amount)}</strong>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500">Person</label>
            <select value={personFilter} onChange={e => setPersonFilter(e.target.value)} className="mt-1 border border-gray-300 rounded p-2 text-sm">
              <option value="">Everyone</option>
              {workforce.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500">Site</label>
            <select value={siteFilter} onChange={e => setSiteFilter(e.target.value)} className="mt-1 border border-gray-300 rounded p-2 text-sm">
              <option value="">All sites</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500">Show</label>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'owed' | 'paid' | 'all')} className="mt-1 border border-gray-300 rounded p-2 text-sm">
              <option value="owed">Still owed</option>
              <option value="paid">Already paid</option>
              <option value="all">Everything</option>
            </select>
          </div>
          <div className="ml-auto text-right">
            <div className="text-xs text-gray-500">Shown</div>
            <div className="text-xl font-bold text-gray-900">{inr(shownTotal)}</div>
          </div>
        </div>

        {isOwner && movable.length > 0 && (
          <div className="px-4 py-2.5 border-b border-gray-200 bg-slate-50 flex flex-wrap items-center gap-3 text-sm" data-testid="payback-move-bar">
            <label className="inline-flex items-center gap-2 text-gray-700">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={pickedRows.length === movable.length}
                onChange={e => setPicked(e.target.checked ? new Set(movable.map(r => r.id)) : new Set())}
              />
              Tick all {movable.length} shown
            </label>
            <span className="text-muted">Were any of these really company expenses, not money owed to someone?</span>
            <button
              type="button"
              disabled={pickedRows.length === 0}
              onClick={() => { setMoveError(''); setMoving(true); }}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 font-semibold text-white disabled:opacity-40"
              data-testid="payback-move-open"
            >
              <ArrowRightLeft className="w-4 h-4" />
              Move {pickedRows.length || ''} to Payments{pickedRows.length ? ' (' + inr(pickedTotal) + ')' : ''}
            </button>
          </div>
        )}
        {moved && (
          <div className="px-4 py-2.5 border-b border-green-200 bg-green-50 text-sm text-green-800" data-testid="payback-moved">
            {moved.count} {moved.count === 1 ? 'entry' : 'entries'} ({inr(moved.amount)}) moved to Payments: they are now expenses on the same sites and dates, and no longer owed.{' '}
            <Link to="/finance/expenses" className="font-semibold underline">See them in Payments</Link>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-gray-500 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading…
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            Nothing here yet. When a mason pays the auto or buys tea for the men, record it the same day.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {rows.map(p => (
              <div key={p.id} className={`p-4 flex flex-wrap gap-3 items-center justify-between ${p.voided ? 'opacity-60' : ''}`}>
                <div className="min-w-0 flex items-start gap-3">
                {isOwner && !p.voided && p.status === 'owed' && (
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0"
                    checked={picked.has(p.id)}
                    onChange={() => togglePick(p.id)}
                    aria-label={'Tick ' + p.reason + ' to move to Payments'}
                    data-testid={'payback-pick-' + p.id}
                  />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-gray-900">
                    {p.reason}
                    {p.voided && <span className="ml-2 text-xs text-red-700 border border-red-200 bg-red-50 rounded px-2 py-0.5">Cancelled</span>}
                  </div>
                  <div className="text-sm text-gray-500">
                    {p.workforceName} · {p.projectName || 'No site'} · <span className="whitespace-nowrap">{format(p.date, 'dd MMM yyyy')}</span>
                  </div>
                  {p.voided && p.voidReason && (
                    <div className="text-xs text-red-700 mt-1">
                      Cancelled: {p.voidReason}
                      {p.movedToExpenseId && <> · <Link to={'/finance/expense/' + p.movedToExpenseId} className="underline">open the expense</Link></>}
                    </div>
                  )}
                </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className={`font-bold ${p.voided ? 'line-through text-gray-500' : 'text-gray-900'}`}>{inr(p.amount)}</div>
                    <div className={`text-xs ${p.status === 'paid' ? 'text-green-700' : 'text-amber-700'}`}>
                      {p.status === 'paid' ? 'Paid' + (p.paidOn ? ' on ' + format(p.paidOn, 'dd MMM') : '') : 'Still owed'}
                    </div>
                  </div>
                  {!p.voided && p.status === 'owed' && (
                    <>
                      <button onClick={() => openEdit(p)} className="p-2 text-gray-500 hover:text-navy-700" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => cancelEntry(p)} className="p-2 text-gray-500 hover:text-red-700" title="Cancel this entry">
                        <Ban className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {moving && (
        <SheetFrame size="md" panelClassName="p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold">Move {pickedRows.length} to Payments</h2>
            <button onClick={() => setMoving(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
          </div>
          <p className="text-sm text-gray-700">
            These <b>{pickedRows.length}</b> entries, <b>{inr(pickedTotal)}</b>, become expenses in Payments with the
            same date, site, amount and words. They stop being owed to {[...new Set(pickedRows.map(r => r.workforceName))].join(' and ')}.
            Each site&rsquo;s cost stays the same: the money moves from &ldquo;to pay back&rdquo; to &ldquo;paid&rdquo;.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700">Paid by</label>
              <select value={movePaidBy} onChange={e => setMovePaidBy(e.target.value as Expense['paidBy'])} className={field} data-testid="payback-move-paidby">
                <option value="Owner personally">Owner Personally</option>
                <option value="Company cash">Company Cash</option>
                <option value="Company bank">Company Bank</option>
                <option value="Company UPI">Company UPI</option>
                <option value="Staff personally">Staff Personally</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Method</label>
              <select value={moveMethod} onChange={e => setMoveMethod(e.target.value)} className={field}>
                <option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Category</label>
              <select value={moveCategory} onChange={e => setMoveCategory(e.target.value)} className={field}>
                <option value="Other">Other</option>
                <option value="Materials">Materials</option>
                <option value="Equipment">Equipment</option>
                <option value="Fuel/Travel">Fuel/Travel</option>
                <option value="Office">Office/Admin</option>
                <option value="Labour/Contractor">Labour/Contractor</option>
              </select>
            </div>
          </div>
          <p className="mt-2 text-xs text-gray-500">One choice for all of them. Any one can be corrected afterwards in Payments (Edit).</p>
          <ul className="mt-3 max-h-48 overflow-y-auto divide-y divide-gray-100 rounded border border-gray-200 text-sm">
            {pickedRows.map(r => (
              <li key={r.id} className="flex justify-between gap-3 px-3 py-1.5">
                <span className="min-w-0 truncate">{format(r.date, 'dd MMM')} · {r.reason} · {r.projectName || 'No site'}</span>
                <span className="shrink-0 font-medium">{inr(r.amount)}</span>
              </li>
            ))}
          </ul>
          {moveError && <div className="mt-3 bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{moveError}</div>}
          <div className="flex justify-end gap-2 pt-4">
            <button type="button" onClick={() => setMoving(false)} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" disabled={moveBusy} onClick={doMove} className="px-4 py-2 bg-accent text-white rounded font-semibold disabled:opacity-50 inline-flex items-center gap-2" data-testid="payback-move-confirm">
              {moveBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              Move {inr(pickedTotal)} to Payments
            </button>
          </div>
        </SheetFrame>
      )}

      {showForm && (
        <SheetFrame size="lg" panelClassName="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">{editing ? 'Edit what he spent' : 'What did he spend?'}</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={save} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Who spent it</label>
                <select required value={who} onChange={e => setWho(e.target.value)} className={field}>
                  <option value="">— choose —</option>
                  {workforce.filter(w => w.isActive).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Which site</label>
                <select value={site} onChange={e => setSite(e.target.value)} className={field}>
                  <option value="">— not for a site —</option>
                  {projects.filter(p => p.status !== 'Completed' && p.status !== 'Cancelled').map(p => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Day he spent it</label>
                  <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={field} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Amount (₹)</label>
                  <input type="number" min="1" required value={amount} onChange={e => setAmount(e.target.value ? Number(e.target.value) : '')} className={field} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">What for</label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  className={field}
                  placeholder="e.g. auto up-down for 3 men, tea and bun, mixer rent"
                />
                <p className="mt-1 text-xs text-gray-500">Write it the way you would say it. There is no fixed list.</p>
              </div>

              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{formError}</div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={busy} className="px-4 py-2 bg-navy-600 text-white rounded hover:bg-navy-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editing ? 'Save changes' : 'Record it'}
                </button>
              </div>
            </form>
        </SheetFrame>
      )}
    </div>
  );
}
