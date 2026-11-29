/**
 * WHERE A SITE'S MONEY WENT, BY HEAD - labour, materials, contractors, other:
 * what has been PAID (money that left) big, and what is still owed under it.
 * Shown at the top of the site's Money tab.
 *
 * 19 Nov 2026: leads with PAID and "to pay", never a "cost so far" mixing the two
 * (Ashwath, after his client checked it). 27 Nov 2026 (UPGRADES 21, from Green
 * Valley): this used to be the "Labour & Materials" tab (SiteCostTab); labour now
 * has its own tab (SiteLabourTab - the attendance register) and materials theirs,
 * so only these figures stay here. Each tile opens the tab or page behind it.
 *
 * All figures come from `lib/siteCost.ts` (the one rule). Nothing is added up here.
 */
import { Link } from 'react-router-dom';
import { ChevronRight, HardHat, IndianRupee, Package, Users } from 'lucide-react';
import type { SiteCost, SiteMoney } from '../../lib/siteCost';
import { InfoTip } from '../../components/InfoTip';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const days = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** One head: what has been PAID (money that left) big, what is still owed under it (UPGRADES 16). */
function Tile({ icon, label, paid, toPay, toPayLabel = 'to pay', note, href, onClick, testId, linkText }: {
  icon: React.ReactNode; label: string; paid: number; toPay: number; toPayLabel?: string; note?: string;
  /** A tile with a page behind it opens it (the Other tile, 18 Nov 2026)... */
  href?: string;
  /** ...or the tab that lists what is behind it (27 Nov 2026). */
  onClick?: () => void;
  testId?: string;
  /** A line saying the tile opens something ("See what this is"). */
  linkText?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
        {icon}{label}
        {(href || onClick) && <ChevronRight className="w-3.5 h-3.5 ml-auto text-gray-400" aria-hidden="true" />}
      </div>
      <div className="mt-1 text-lg font-bold text-gray-900 whitespace-nowrap" data-testid={testId ? testId + '-paid' : undefined}>{inr(paid)} <span className="text-xs font-normal text-gray-500">paid</span></div>
      <div className="text-sm mt-0.5" data-testid={testId ? testId + '-topay' : undefined}>
        {toPay > 0
          ? <span className="text-orange-700 font-medium">{inr(toPay)} {toPayLabel}</span>
          : paid > 0 ? <span className="text-green-700">all paid</span> : <span className="text-gray-400">nothing yet</span>}
      </div>
      {note && <div className="text-xs text-gray-500 mt-0.5">{note}</div>}
      {linkText && <div className="text-xs font-medium text-navy-700 mt-1">{linkText}</div>}
    </>
  );
  // flex-col from the top: a <button> centres its content by default, so a tile with
  // no note sat lower than the one beside it (seen at 375 px, 27 Nov 2026).
  const box = 'flex h-full w-full flex-col justify-start rounded-lg border border-gray-200 bg-white p-3 text-left hover:border-navy-300 hover:bg-slate-50';
  if (href) return <Link to={href} className={box} data-testid={testId}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={box} data-testid={testId}>{body}</button>;
  return <div className="rounded-lg border border-gray-200 bg-white p-3" data-testid={testId}>{body}</div>;
}

interface Props {
  /** False while the lists behind the figures are still arriving. */
  ready?: boolean;
  cost: SiteCost;
  /** The site's payments, split by head - the same "paid" as the Money card. */
  money: SiteMoney;
  /** Opens the tab that lists what is behind a tile. */
  onOpen?: (tab: 'labour' | 'materials' | 'contractors') => void;
  /** The page listing every rupee in Other (SiteOtherCosts). */
  otherHref?: string;
}

export function SiteCostSummary({ ready = true, cost, money, onOpen, otherHref }: Props) {
  if (!ready) {
    return <p className="py-6 text-center text-sm text-gray-400" data-testid="site-cost-loading">Adding up…</p>;
  }
  return (
    <div className="bg-slate-50 rounded-lg border border-gray-200 p-3 sm:p-4" data-testid="site-cost-summary">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <h3 className="font-semibold text-gray-900 flex items-center">
          Paid and still to pay
          <InfoTip>&ldquo;Paid&rdquo; is money that has left for each. &ldquo;To pay&rdquo; is owed and not paid yet: wages earned, unpaid shop bills, what is left on a contractor&rsquo;s agreed amount, money to pay back to workers.</InfoTip>
        </h3>
        {/* Two equal columns on a phone, so neither figure runs off a 375 px screen. */}
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:gap-5 sm:text-right">
          <div className="min-w-0">
            <div className="text-xs text-gray-500">Paid</div>
            <div className="text-xl font-bold text-gray-900 whitespace-nowrap" data-testid="site-cost-paid">{inr(money.paidOut)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-xs text-gray-500">Still to pay</div>
            <div className={`text-xl font-bold whitespace-nowrap ${money.toPay > 0 ? 'text-orange-700' : 'text-green-700'}`} data-testid="site-cost-topay">{inr(money.toPay)}</div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile
          icon={<Users className="w-3.5 h-3.5" />} label="Labour" paid={money.paidParts.labour} toPay={cost.labour.toPay}
          note={days(cost.labour.days) + ' man-days'}
          onClick={onOpen && (() => onOpen('labour'))} testId="site-tile-labour"
        />
        <Tile
          icon={<Package className="w-3.5 h-3.5" />} label="Materials" paid={money.paidParts.materials} toPay={cost.materials.toPay}
          note={cost.materials.movedIn || cost.materials.movedOut
            ? inr(cost.materials.billed) + ' billed' + (cost.materials.movedIn ? ' + ' + inr(cost.materials.movedIn) + ' in' : '') + (cost.materials.movedOut ? ' − ' + inr(cost.materials.movedOut) + ' out' : '')
            : undefined}
          onClick={onOpen && (() => onOpen('materials'))} testId="site-tile-materials"
        />
        <Tile
          icon={<HardHat className="w-3.5 h-3.5" />} label="Contractors" paid={money.paidParts.contractors} toPay={cost.contractors.toPay}
          note={cost.contractors.cost ? inr(cost.contractors.cost) + ' agreed' : undefined}
          onClick={onOpen && (() => onOpen('contractors'))} testId="site-tile-contractors"
        />
        {/* Supervisor cash is shown beside Other, not in it: the advance belongs to no
            site, so it is not in this site's Paid (Alpha, 22 Nov 2026 - checklist F33). */}
        <Tile
          icon={<IndianRupee className="w-3.5 h-3.5" />} label="Other" paid={money.paidParts.other}
          toPay={cost.payBacks.toPay} toPayLabel="to pay back"
          href={otherHref} testId="site-cost-other" linkText={otherHref ? 'See what this is' : undefined}
          note={cost.siteCash ? '+ ' + inr(cost.siteCash) + ' supervisor cash spent here' : undefined}
        />
      </div>
    </div>
  );
}
