/**
 * "YES, BUT HOW MUCH OF THAT IS HIS?" — the breakdown behind one man's figure.
 *
 * Ashwath, 28 Sep 2026: on the Saturday settle-up, tapping Rajan showed one
 * number — the whole amount due to him — with no way to see that ₹7,800 of it is
 * his own six days and ₹1,700 is the three men he brought.
 *
 * Rebuilt 27 Nov 2026 from Alpha's client: "Paid −₹40,050" sat in the same Amount
 * column as every ₹900 day, under a heading "What", and nobody could tell what was
 * paid, what was owed, or what the ₹40,050 was for. Now:
 *  - the sum is written out on top: owed to him − paid to him = still to pay;
 *  - two money columns, "Owed to him" and "Paid to him", never one;
 *  - every day says Paid, Unpaid or "₹x due" (the one oldest-days-first rule,
 *    lib/siteLabour.ts dayPayments);
 *  - a payment counts only HIS share of the cash (lib/ledger.ts shareOfPayment) and
 *    says the rest: "₹40,050 handed over: ₹35,550 his days + ₹4,500 for HINDI 2",
 *    how it was paid, the note, who recorded it, and opens the payment itself;
 *  - money paid for him through his head is on his list too.
 *
 * Numbers come from `lib/labourSheet.ts`, the same place the report gets them.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { personDayLines } from '../../lib/labourSheet';
import { dayPayments } from '../../lib/siteLabour';
import { AttendanceRecord, PayBack, Project, WagePayment, Workforce } from '../../types';
import { buildWageSplit } from '../../lib/wageSplit';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Long histories are cut off rather than allowed to bury the screen. */
const MAX_LINES = 20;

export function PersonBreakdown(props: {
  personId: string;
  name: string;
  records: AttendanceRecord[];
  wagePayments: WagePayment[];
  payBacks: PayBack[];
  projects: Project[];
  /** Everyone, so each day can say whether it is paid. Without it the status is left out. */
  workforce?: Workforce[];
  from?: number;
  to?: number;
}) {
  const { personId, name, records, wagePayments, payBacks, projects, workforce, from, to } = props;
  const windowed = from !== undefined || to !== undefined;

  const dayPay = useMemo(
    () => (workforce ? dayPayments({ workforce, attendance: records, wagePayments }) : null),
    [workforce, records, wagePayments],
  );
  // Which sites each payment paid, from his days (29 Nov 2026) - named on each payment line.
  const wageSplit = useMemo(
    () => (workforce && dayPay ? buildWageSplit({ workforce, attendance: records, wagePayments, payBacks, dayPay }) : undefined),
    [workforce, records, wagePayments, payBacks, dayPay],
  );
  const lines = useMemo(
    () => personDayLines({ personId, from, to, records, wagePayments, payBacks, projects, wageSplit }),
    [personId, from, to, records, wagePayments, payBacks, projects, wageSplit],
  );

  const sum = (k: string) => lines.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0);
  const own = sum('own');
  const helpers = sum('helper');
  // Money he spent for us that was already repaid is not owed any more.
  const spentOwed = lines
    .filter((l) => l.kind === 'spent' && !l.what.endsWith('(already repaid)'))
    .reduce((s, l) => s + l.amount, 0);
  const owedToHim = own + helpers + spentOwed;
  const paidToHim = -sum('advance');
  const stillToPay = owedToHim - paidToHim;
  const days = lines
    .filter((l) => l.kind === 'own')
    .reduce((n, l) => n + (l.what.startsWith('Half') ? 0.5 : 1), 0);

  // Newest first - the question is nearly always about this week - but the lines
  // WITHIN a day keep their order, so Helper 1 still reads above Helper 2.
  const shown = [...lines].sort((a, b) => b.date - a.date).slice(0, MAX_LINES);
  const hidden = lines.length - shown.length;

  if (lines.length === 0) {
    return <div className="px-4 py-3 text-sm text-gray-500">No days, spends or payments recorded for {name}.</div>;
  }

  const status = (key?: string) => {
    const d = key && dayPay ? dayPay.get(key) : undefined;
    if (!d || d.amount <= 0) return null;
    if (d.unpaid <= 0) return <span className="rounded bg-green-50 px-1.5 py-0.5 text-[12px] font-medium text-green-800">Paid</span>;
    if (d.paid <= 0) return <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[12px] font-medium text-orange-800">Unpaid</span>;
    return <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-900">{inr(d.unpaid)} due</span>;
  };

  return (
    <div className="border-t border-gray-200 bg-slate-50" data-testid={'breakdown-' + personId}>
      {/* The sum, written out the way the owner checks it. */}
      <div className="px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="rounded border border-gray-200 bg-white px-2 py-1">
            <span className="text-[12px] text-muted">Owed to him </span>
            <b className="text-gray-900" data-testid="breakdown-owed">{inr(owedToHim)}</b>
          </span>
          <span className="text-gray-400">−</span>
          <span className="rounded border border-green-200 bg-white px-2 py-1">
            <span className="text-[12px] text-green-800">Paid to him </span>
            <b className="text-green-800" data-testid="breakdown-paid">{inr(paidToHim)}</b>
          </span>
          <span className="text-gray-400">=</span>
          <span className="rounded border border-orange-200 bg-orange-50 px-2 py-1">
            <span className="text-[12px] text-orange-800">{stillToPay < 0 ? 'Paid ahead ' : 'Still to pay '}</span>
            <b className="text-orange-800" data-testid="breakdown-left">{inr(Math.abs(stillToPay))}</b>
          </span>
        </div>
        <p className="mt-1.5 text-[13px] text-muted">
          {windowed ? 'This period: ' : 'All time: '}
          {days} {days === 1 ? 'day' : 'days'} of his own {inr(own)}
          {helpers > 0 && <> + men he brought {inr(helpers)}</>}
          {spentOwed > 0 && <> + spent for us {inr(spentOwed)}</>}
          {windowed && ' — the total above each team is for all time'}
        </p>
      </div>

      <div className="border-y border-gray-200 bg-white">
        <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-1.5 text-[12px] font-medium uppercase tracking-wide text-gray-500">
          <span className="min-w-0 flex-1">Day and work</span>
          <span className="w-[86px] shrink-0 text-right">Owed to him</span>
          <span className="w-[86px] shrink-0 text-right">Paid to him</span>
        </div>
        <ul className="divide-y divide-gray-100">
          {shown.map((l, i) => {
            const pay = l.payment;
            const isPay = l.kind === 'advance';
            return (
              <li
                key={i}
                className={clsx(
                  'flex items-start gap-2 px-4 py-2',
                  l.kind === 'helper' && 'bg-amber-50/50',
                  isPay && 'bg-green-50/60',
                )}
              >
                <div className={clsx('min-w-0 flex-1', l.kind === 'helper' && 'pl-4')}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="whitespace-nowrap text-[13px] text-gray-500">{l.dayName} {l.dateLabel}</span>
                    <span className={clsx('text-[14px]', isPay ? 'font-semibold text-green-900' : l.kind === 'helper' ? 'text-amber-900' : 'text-gray-900')}>
                      {l.kind === 'helper' ? '↳ ' + l.what
                        : l.kind === 'spent' ? 'Spent for us: ' + l.what
                        : isPay && pay ? l.what + ' · ' + pay.method
                        : l.what}
                    </span>
                    {l.kind === 'own' && status(l.dayKey)}
                    {l.kind === 'spent' && (
                      l.what.endsWith('(already repaid)')
                        ? <span className="rounded bg-green-50 px-1.5 py-0.5 text-[12px] font-medium text-green-800">Repaid</span>
                        : <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-900">To pay back</span>
                    )}
                  </div>
                  <div className="text-[13px] text-muted">{l.siteName}</div>
                  {isPay && pay && (
                    <div className="mt-0.5 space-y-0.5 text-[13px] text-green-900/80">
                      {pay.handedOver > -l.amount && (
                        <div>
                          {inr(pay.handedOver)} handed over: {inr(-l.amount)} his days
                          {pay.forOthers.map((o) => <span key={o.workforceName}> + {inr(o.amount)} for {o.workforceName}</span>)}
                          {pay.payBack > 0 && <> + {inr(pay.payBack)} repaid for what he spent</>}
                        </div>
                      )}
                      {pay.viaHead && <div>His share of the cash given to {pay.viaHead}</div>}
                      {(pay.note || pay.byName) && (
                        <div>
                          {pay.note && <>&ldquo;{pay.note}&rdquo;</>}
                          {pay.note && pay.byName && ' · '}
                          {pay.byName && <>recorded by {pay.byName}</>}
                        </div>
                      )}
                      {pay.expenseId && (
                        <Link to={'/finance/expense/' + pay.expenseId} className="font-medium text-accent-ink hover:underline">
                          Open this payment
                        </Link>
                      )}
                    </div>
                  )}
                </div>
                <span className={clsx('w-[86px] shrink-0 text-right text-[14px] font-medium tabular-nums', l.kind === 'helper' ? 'text-amber-900' : 'text-gray-900')}>
                  {l.amount > 0 ? inr(l.amount) : ''}
                </span>
                <span className="w-[86px] shrink-0 text-right text-[14px] font-semibold tabular-nums text-green-800">
                  {isPay ? inr(-l.amount) : ''}
                </span>
              </li>
            );
          })}
          {hidden > 0 && (
            <li className="px-4 py-1.5 text-[13px] text-gray-500">
              …and {hidden} earlier {hidden === 1 ? 'line' : 'lines'}. Open {name}&rsquo;s page for the full history.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
