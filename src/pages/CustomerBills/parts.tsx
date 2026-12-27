/**
 * Pieces shared by the bill list, the bill page, and the Bills block on a site's Money tab
 * and a customer's page - so all of them add up the same way (lib/customerBill.ts).
 */
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, ReceiptText } from 'lucide-react';
import { format } from 'date-fns';
import { Badge, ListRow, type BadgeTone } from '../../ui';
import { InfoTip } from '../../components/InfoTip';
import { useCustomerBillStore } from '../../store/customerBillStore';
import { useFinanceStore } from '../../store/financeStore';
import { useAgreementStore } from '../../store/agreementStore';
import { useStageStore } from '../../store/stageStore';
import { STATUS_LABEL, billState, rupees, summariseBills, type BillStatus, type BillsSummary, type StageDue } from '../../lib/customerBill';
import type { AgreementVersion, CustomerBill, CustomerPayment } from '../../types';

const TONE: Record<BillStatus, BadgeTone> = { raised: 'blue', part: 'amber', paid: 'green', cancelled: 'grey' };

export function BillBadge({ status }: { status: BillStatus }) {
  return <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function BillRow({ bill, payments, where }: { bill: CustomerBill; payments: CustomerPayment[]; where?: ReactNode }) {
  const s = billState(bill, payments);
  return (
    <ListRow
      to={`/customer-bills/${bill.id}`}
      testid={`bill-row-${bill.id}`}
      title={<span className="font-medium">{bill.title}</span>}
      sub={<>
        {where && <span className="block">{where}</span>}
        <span className="block">{bill.number} · {format(bill.date, 'dd MMM yyyy')}{bill.currentVersion > 1 ? ` · Version ${bill.currentVersion}` : ''}</span>
        {s.status === 'part' && <span className="block text-amber-800">{rupees(s.due)} still due</span>}
      </>}
      value={<span className={bill.cancelled ? 'text-gray-400 line-through' : ''}>{rupees(bill.total)}</span>}
      valueSub={<span className="mt-1 inline-block"><BillBadge status={s.status} /></span>}
    />
  );
}

/** Billed / Received / Still due. "Received" is what was paid against these bills only. */
export function BillFigures({ summary, ready, testid }: { summary: BillsSummary; ready: boolean; testid: string }) {
  const cell = (label: string, value: number, tone: string, id: string) => (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2.5 sm:block sm:px-5 sm:py-3">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={`text-[18px] font-semibold tabular-nums ${tone}`} data-testid={`${testid}-${id}`}>{ready ? rupees(value) : '…'}</div>
    </div>
  );
  return (
    <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {cell('Billed', summary.billed, 'text-gray-900', 'billed')}
      {cell('Received on bills', summary.received, 'text-green-700', 'received')}
      {cell('Still due on bills', summary.due, summary.due > 0 ? 'text-amber-700' : 'text-gray-900', 'due')}
    </div>
  );
}

/** The Bills block on a site's Money tab (siteId) and on a customer's page (customerId). */
export function BillsBlock({ siteId, customerId, siteName }: { siteId?: string; customerId?: string; siteName?: (id: string) => string }) {
  const { bills, loading, error, subscribeCustomerBills } = useCustomerBillStore();
  const { payments, loading: moneyLoading } = useFinanceStore();
  useEffect(() => subscribeCustomerBills(), [subscribeCustomerBills]);
  const mine = bills.filter((b) => (siteId ? b.projectId === siteId : b.customerId === customerId));
  const ready = !loading && !moneyLoading;
  const query = siteId ? `site=${siteId}` : `customer=${customerId}`;
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" data-testid="bills-block">
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-2 sm:px-5">
        <h3 className="flex items-center font-semibold text-gray-900">
          Bills to the customer
          <InfoTip>A bill asks the customer for money. It is not counted as received until he pays and you record the payment.</InfoTip>
        </h3>
        <Link to={`/customer-bills/new${siteId ? `?site=${siteId}` : ''}`} className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-medium text-accent-ink hover:underline" data-testid="bills-block-new">
          <Plus className="h-4 w-4" /> New bill
        </Link>
      </div>
      {error ? (
        <p className="p-4 text-sm text-red-700" role="alert">Could not read the bills: {error}</p>
      ) : loading ? (
        <p className="p-4 text-sm text-gray-500">Loading…</p>
      ) : mine.length === 0 ? (
        <p className="p-4 text-sm text-gray-500">No bills made yet.</p>
      ) : (
        <>
          <BillFigures summary={summariseBills(mine, payments)} ready={ready} testid="bills-block" />
          <div className="border-t border-line">
            {mine.slice(0, 5).map((b) => <BillRow key={b.id} bill={b} payments={payments} where={siteName?.(b.projectId)} />)}
          </div>
          {mine.length > 5 && (
            <Link to={`/customer-bills?${query}`} className="flex min-h-[44px] items-center justify-center gap-1 border-t border-line text-sm font-medium text-accent-ink hover:bg-gray-50" data-testid="bills-block-all">
              View full list ({mine.length}) <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </>
      )}
    </div>
  );
}

/**
 * "Bill this stage" on an agreement: each line of the SAVED payment schedule with its bill,
 * or the button that makes one. It reads the saved version, not the boxes being typed in.
 */
export function StageBills({ saved, editing }: { saved?: AgreementVersion; editing: AgreementVersion }) {
  const { bills, loading, subscribeCustomerBills } = useCustomerBillStore();
  const { payments, subscribeFinance } = useFinanceStore();
  useEffect(() => {
    const unsubs = [subscribeCustomerBills(), subscribeFinance()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeCustomerBills, subscribeFinance]);
  const stages = saved?.paymentSchedule || [];
  if (!saved || stages.length === 0) return null;
  const unsaved = saved !== editing && JSON.stringify(saved) !== JSON.stringify(editing);
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow sm:p-6" data-testid="stage-bills">
      <h2 className="border-b pb-2 text-lg font-medium">Bill the customer, stage by stage</h2>
      {unsaved && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Save the agreement first. Bills are made from the saved stages.</p>}
      <ul className="divide-y divide-gray-100">
        {stages.map((s) => {
          const made = bills.filter((b) => !b.cancelled && b.source.agreementId === saved.agreementId && b.source.scheduleLineId === s.id);
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <div className="break-words text-[15px] text-gray-900">{s.description || 'Stage payment'}</div>
                <div className="text-[13px] text-muted">{s.percentage ? `${Number(s.percentage.toFixed(2))}% · ` : ''}{rupees(s.amount || 0)}</div>
              </div>
              {loading ? <span className="text-sm text-gray-400">…</span> : made.length ? (
                <div className="space-y-1">
                  {made.map((b) => (
                    <Link key={b.id} to={`/customer-bills/${b.id}`} className="flex min-h-[40px] items-center gap-2 text-sm font-medium text-accent-ink hover:underline">
                      {b.number} <BillBadge status={billState(b, payments).status} />
                    </Link>
                  ))}
                </div>
              ) : unsaved || !(s.amount > 0) ? null : (
                <Link to={`/customer-bills/new?agreement=${saved.agreementId}&stage=${encodeURIComponent(s.id)}`} data-testid={`bill-stage-${s.id}`}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-gray-300 px-3 text-sm font-medium text-accent-ink hover:bg-gray-50">
                  Bill this stage
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Under a FINISHED stage: the bill that is due for it, or the button that makes it. */
export function FinishedStageBill({ dues }: { dues: StageDue[] }) {
  const { payments } = useFinanceStore();
  if (!dues.length) return null;
  return (
    <ul className="divide-y divide-green-200 border-t border-green-200 bg-green-50 px-4" data-testid="finished-stage-bill">
      {dues.map((d) => (
        <li key={d.line.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <div className="break-words text-[15px] font-medium text-gray-900">{d.line.description || 'Stage payment'}</div>
            <div className="text-[13px] text-gray-700">
              {rupees(d.line.amount)}
              {d.alreadyReceived > 0 && (d.canBill ? ` · ${rupees(d.alreadyReceived)} already received` : ' received')}
            </div>
          </div>
          {d.bills.length > 0 ? (
            <div>
              {d.bills.map((b) => (
                <Link key={b.id} to={`/customer-bills/${b.id}`} className="flex min-h-[44px] items-center gap-2 text-sm font-medium text-accent-ink hover:underline">
                  {b.number} <BillBadge status={billState(b, payments).status} />
                </Link>
              ))}
            </div>
          ) : d.canBill && (
            <Link to={`/customer-bills/new?agreement=${d.agreementId}&stage=${encodeURIComponent(d.line.id)}`} data-testid={`finished-stage-make-bill-${d.line.id}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-green-700 px-4 text-[15px] font-medium text-white hover:bg-green-800">
              <ReceiptText className="h-4 w-4" /> Make bill
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/** On an agreement's payment line: the work stage that makes it due. */
export function DueWhenStage({ agreementId, value, onChange }: { agreementId?: string; value?: string; onChange: (stageId: string | undefined) => void }) {
  const projectId = useAgreementStore((s) => s.agreements.find((a) => a.id === agreementId)?.projectId);
  const { stages, subscribeStages } = useStageStore();
  const subscribeAgreements = useAgreementStore((s) => s.subscribeAgreements);
  useEffect(() => subscribeAgreements(), [subscribeAgreements]);
  useEffect(() => (projectId ? subscribeStages(projectId) : undefined), [projectId, subscribeStages]);
  const list = (projectId && stages[projectId]) || [];
  if (!list.length) return null;
  return (
    <label className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-gray-600">
      Due when this stage is finished
      <select value={value || ''} onChange={(e) => onChange(e.target.value || undefined)} data-testid="due-when-stage"
        className="min-h-[40px] min-w-0 max-w-full flex-1 basis-40 rounded border border-gray-300 bg-white px-2 text-sm text-gray-900">
        <option value="">Not tied to a stage</option>
        {[...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
      </select>
    </label>
  );
}
