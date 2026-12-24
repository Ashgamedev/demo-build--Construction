/**
 * EVERY BILL TO A CUSTOMER, newest first. `?site=` and `?customer=` narrow it (the "View full
 * list" links on a site and on a customer's page). The three figures on top always add up the
 * bills listed below them.
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Plus } from 'lucide-react';
import { Button, Card, Chips, Empty, Fab, PageTitle, SearchBox, inputClass } from '../../ui';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { useFinanceStore } from '../../store/financeStore';
import { useCustomerBillStore } from '../../store/customerBillStore';
import { billState, summariseBills, type BillStatus } from '../../lib/customerBill';
import { matchesList, presetRange, type RangePreset } from '../../lib/listFilters';
import { BillFigures, BillRow } from './parts';

const PAGE = 50;
type StatusFilter = 'all' | BillStatus;
const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'raised', label: 'Raised' }, { value: 'part', label: 'Part paid' },
  { value: 'paid', label: 'Paid' }, { value: 'cancelled', label: 'Cancelled' },
];

export function BillList() {
  const [params] = useSearchParams();
  const siteId = params.get('site');
  const customerId = params.get('customer');
  const { bills, loading, error, subscribeCustomerBills } = useCustomerBillStore();
  const { payments, loading: moneyLoading, subscribeFinance } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const [search, setSearch] = useState('');
  const [preset, setPreset] = useState<RangePreset>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [count, setCount] = useState(PAGE);

  useEffect(() => {
    const unsubs = [subscribeCustomerBills(), subscribeFinance(), subscribeProjects(), subscribeCustomers()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeCustomerBills, subscribeFinance, subscribeProjects, subscribeCustomers]);

  const siteName = (id: string) => projects.find((p) => p.id === id)?.title || '';
  const customerName = (id: string) => customers.find((c) => c.id === id)?.name || '';
  const scope = siteId ? siteName(siteId) : customerId ? customerName(customerId) : '';
  const found = bills.filter((b) => (!siteId || b.projectId === siteId) && (!customerId || b.customerId === customerId)
    && matchesList({ preset, from, to, search }, b.date, [b.number, b.title, siteName(b.projectId), customerName(b.customerId), String(b.total)]));
  const withState = found.map((b) => ({ bill: b, status: billState(b, payments).status }));
  const shown = withState.filter((x) => status === 'all' || x.status === status).map((x) => x.bill);
  const ready = !loading && !moneyLoading;
  const choose = (p: RangePreset) => {
    setPreset(p);
    if (p !== 'custom') { const r = presetRange(p); setFrom(r.from); setTo(r.to); }
  };

  return (
    <div className="space-y-4 pb-24" data-testid="bill-list">
      <PageTitle title="Bills to customers" subtitle={scope || undefined} backTo={siteId ? `/projects/${siteId}?tab=finances` : customerId ? `/customers/${customerId}` : undefined} />

      {scope && (
        <p className="text-sm text-gray-700">
          Only {scope}. <Link to="/customer-bills" className="inline-flex min-h-[40px] items-center font-medium text-accent-ink underline">Show every bill</Link>
        </p>
      )}

      <Card padded={false}><BillFigures summary={summariseBills(shown, payments)} ready={ready} testid="bill-list" /></Card>

      <SearchBox value={search} onChange={setSearch} placeholder="Customer, site, bill number" testid="bill-search" />
      <Chips label="Status" value={status} onChange={setStatus}
        options={STATUSES.map((s) => ({ ...s, count: ready ? (s.value === 'all' ? withState.length : withState.filter((x) => x.status === s.value).length) : undefined, testid: `bill-status-${s.value}` }))} />
      <div className="space-y-2">
        <Chips label="Dates" value={preset} onChange={choose}
          options={[{ value: 'all', label: 'Any date' }, { value: 'month', label: 'This month' }, { value: 'lastMonth', label: 'Last month' }, { value: 'custom', label: 'Choose dates' }]} />
        {preset === 'custom' && (
          <div className="grid max-w-md grid-cols-2 gap-2">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} aria-label="From" />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} aria-label="To" />
          </div>
        )}
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Could not read the bills: {error}</p>}
      <Card padded={false}>
        {!ready ? <p className="p-6 text-center text-muted">Loading…</p> : shown.length === 0 ? (
          <Empty icon={FileText} title={bills.length ? 'No bill matches this.' : 'No bills yet'}>
            {bills.length ? undefined : 'Make one from a quotation, from a stage of an agreement, or from scratch.'}
          </Empty>
        ) : shown.slice(0, count).map((b) => (
          <BillRow key={b.id} bill={b} payments={payments} where={[customerName(b.customerId), siteName(b.projectId)].filter(Boolean).join(' · ')} />
        ))}
      </Card>
      {ready && shown.length > count && <Button variant="outline" block onClick={() => setCount((n) => n + PAGE)}>Show more ({shown.length - count} left)</Button>}

      <Fab icon={Plus} label="New bill" to={`/customer-bills/new${siteId ? `?site=${siteId}` : ''}`} testid="bill-new" />
    </div>
  );
}
