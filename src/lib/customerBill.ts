/**
 * BILLS TO THE CUSTOMER - the rules, with nothing from the screens or the database in
 * here so `npm run test:customerbills` can prove them (BILLING-PLAN.md, 24 Dec 2026).
 *
 * A bill is a REQUEST for money. It is never money in hand: nothing in lib/siteCost.ts
 * reads a bill, so raising one moves no figure on a site. Whether a bill is Raised, Part
 * paid or Paid is WORKED OUT from the live payments that name it, never stored, so it
 * can never disagree with the money.
 *
 * Not to be confused with `billStore` / `VendorBill`: those are bills FROM shops.
 */
import type {
  CustomerBill, CustomerBillGst, CustomerBillLine, CustomerBillTotals, FreeformColumn, QuotationVersion,
} from '../types';

export const DEFAULT_GST_RATE = 18;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** A line's amount: quantity x rate, to the paisa. */
export function lineAmount(quantity: number, rate: number): number {
  return round2((Number(quantity) || 0) * (Number(rate) || 0));
}

/**
 * The foot of the bill. GST is chosen per bill:
 *   none      the lines add up to the total
 *   included  the prices already hold the GST; it is only shown separately
 *   onTop     GST is added to the lines
 * The total is a whole number of rupees; what was rounded is kept as `roundOff`.
 */
export function billTotals(lines: Pick<CustomerBillLine, 'amount'>[], gstMode: CustomerBillGst, gstRate: number): CustomerBillTotals {
  const linesTotal = round2(lines.reduce((s, l) => s + (l.amount || 0), 0));
  const rate = gstMode === 'none' ? 0 : Math.max(0, Number(gstRate) || 0);
  const taxable = gstMode === 'included' ? round2((linesTotal * 100) / (100 + rate)) : linesTotal;
  const gst = gstMode === 'none' ? 0 : gstMode === 'included' ? round2(linesTotal - taxable) : round2((linesTotal * rate) / 100);
  const exact = round2(taxable + gst);
  const total = Math.round(exact);
  return { linesTotal, taxable, gst, roundOff: round2(total - exact), total };
}

/** April to March: "26-27". */
export function financialYear(date: number): string {
  const d = new Date(date);
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const two = (y: number) => String(y % 100).padStart(2, '0');
  return `${two(start)}-${two(start + 1)}`;
}

/** Bills with GST run in a series of their own (tax invoices must be numbered without
 *  gaps, at most 16 characters): TB/T/26-27/0001 beside TB/B/26-27/0001. */
export function billSeries(gstMode: CustomerBillGst): 'B' | 'T' {
  return gstMode === 'none' ? 'B' : 'T';
}

export function billNumber(prefix: string, series: 'B' | 'T', fy: string, sequence: number): string {
  return `${prefix}/${series}/${fy}/${String(sequence).padStart(4, '0')}`;
}

/** ₹5,00,000 · −₹0.40 · ₹84,745.76 (paise only when there are any). */
export function rupees(n: number): string {
  const whole = Number.isInteger(n);
  return `${n < 0 ? '−' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export type BillStatus = 'raised' | 'part' | 'paid' | 'cancelled';

export const STATUS_LABEL: Record<BillStatus, string> = {
  raised: 'Raised', part: 'Part paid', paid: 'Paid', cancelled: 'Cancelled',
};

export interface BillState {
  status: BillStatus;
  received: number;
  /** Still due on this bill, never below zero. 0 on a cancelled bill. */
  due: number;
}

type PaymentLike = { customerBillId?: string; amount?: number; voided?: boolean };

/** Where one bill stands, from the payments themselves. A deleted payment drops out. */
export function billState(bill: Pick<CustomerBill, 'id' | 'total' | 'cancelled'>, payments: PaymentLike[]): BillState {
  const received = round2(payments
    .filter((p) => p.customerBillId === bill.id && !p.voided)
    .reduce((s, p) => s + (p.amount || 0), 0));
  if (bill.cancelled) return { status: 'cancelled', received, due: 0 };
  const due = Math.max(0, round2(bill.total - received));
  return { status: due === 0 ? 'paid' : received > 0 ? 'part' : 'raised', received, due };
}

export interface BillsSummary { billed: number; received: number; due: number; count: number }

/** Billed / Received / Still due for a set of bills. Cancelled bills are in none of them. */
export function summariseBills(bills: Pick<CustomerBill, 'id' | 'total' | 'cancelled'>[], payments: PaymentLike[]): BillsSummary {
  const out = { billed: 0, received: 0, due: 0, count: 0 };
  for (const b of bills) {
    if (b.cancelled) continue;
    const s = billState(b, payments);
    out.billed += b.total;
    out.received += s.received;
    out.due += s.due;
    out.count += 1;
  }
  return out;
}

/** Why a bill may not be cancelled or made smaller; '' when it may. */
export function whyNotCancel(received: number): string {
  return received > 0
    ? `₹${received.toLocaleString('en-IN')} has been received against this bill. Delete that income first, then cancel the bill.`
    : '';
}
export function whyNotTotal(total: number, received: number): string {
  if (!(total > 0)) return 'The bill comes to ₹0. Fill in the quantity and the rate.';
  return total < received
    ? `₹${received.toLocaleString('en-IN')} has already been received against this bill, so it cannot come to less than that.`
    : '';
}

// ---- Starting a bill ------------------------------------------------------------

type DraftLine = Omit<CustomerBillLine, 'id'>;

/** "Roof slab" + "Roof slab — 20% of ₹25,00,000". The words that name the bill (and are
 *  printed on its receipt) carry NO contract value: receipts never show it. */
export function linesFromStage(
  stage: { description: string; percentage: number; amount: number }, contractValue: number,
): { title: string; lines: DraftLine[] } {
  const title = stage.description.trim() || 'Stage payment';
  const share = stage.percentage > 0 && contractValue > 0
    ? ` — ${Number(stage.percentage.toFixed(2))}% of ₹${contractValue.toLocaleString('en-IN')}`
    : '';
  return { title, lines: [{ description: title + share, quantity: 1, unit: '', rate: stage.amount, amount: stage.amount }] };
}

export interface StageLine { agreementId: string; line: { id: string; description: string; percentage: number; amount: number; linkedStageId?: string } }
export interface StageDue extends StageLine {
  /** Live bills already made for this line. */
  bills: CustomerBill[];
  /** Money received for this stage without a bill, counted against this line. */
  alreadyReceived: number;
  /** Nothing asked for yet and not already paid: offer "Make bill". */
  canBill: boolean;
}

/**
 * What the customer owes for one work stage: the lines of the site's agreements that are due
 * when it finishes. Money that came in for the stage before there was a bill is counted
 * against its lines in order, so a stage that is already paid is not asked for again.
 */
export function stageDues(
  stageId: string, lines: StageLine[], bills: CustomerBill[],
  payments: { voided?: boolean; customerBillId?: string; allocations?: { stageId?: string; amount: number }[] }[],
): StageDue[] {
  let loose = payments.filter((p) => !p.voided && !p.customerBillId)
    .reduce((s, p) => s + (p.allocations || []).reduce((t, a) => t + (a.stageId === stageId ? a.amount || 0 : 0), 0), 0);
  return lines.filter((l) => l.line.linkedStageId === stageId && l.line.amount > 0).map((l) => {
    const made = bills.filter((b) => !b.cancelled && b.source.agreementId === l.agreementId && b.source.scheduleLineId === l.line.id);
    const alreadyReceived = made.length ? 0 : Math.min(loose, l.line.amount);
    loose = round2(loose - alreadyReceived);
    return { ...l, bills: made, alreadyReceived, canBill: !made.length && alreadyReceived < l.line.amount };
  });
}

/** "1,18,000" / "Rs. 96,000" / "550/-" -> a number; words -> null. */
export function readAmount(text: string | undefined): number | null {
  const t = String(text ?? '').replace(/rs\.?|₹|inr|\/-|,|\s/gi, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** The letter-pad column holding the money: named so, else the last right-aligned one. */
function amountColumn(cols: FreeformColumn[]): FreeformColumn | undefined {
  return cols.find((c) => /amount|total|value/i.test(c.name)) || [...cols].reverse().find((c) => c.align === 'right');
}

/** A measured item has no unit typed anywhere: three sizes are cu.ft, two sq.ft, one running
 *  feet. Rows that do not agree leave it empty for the person to type. */
function measuredUnit(rows?: { length?: string; width?: string; height?: string }[]): string {
  const sizes = new Set((rows || []).map((r) => [r.length, r.width, r.height].filter((x) => /[1-9]/.test(x || '')).length));
  return sizes.size === 1 ? ['', 'rft', 'sq.ft', 'cu.ft'][[...sizes][0]] : '';
}

/**
 * The lines a quotation already holds. A rate-per-sq.ft quotation (labour, full
 * specification) has no area in it, so its lines come with the quantity EMPTY for the
 * person to type - never a guess.
 */
export function linesFromQuotation(v: Partial<QuotationVersion>): { title: string; lines: DraftLine[] } {
  const title = (v.subject || '').trim() || 'Work done';
  const line = (description: string, quantity: number, unit: string, rate: number): DraftLine => ({
    description, quantity, unit, rate, amount: lineAmount(quantity, rate),
  });
  let lines: DraftLine[] = [];
  if (v.type === 'measurement') {
    lines = (v.measurementGroups || []).flatMap((g) => g.items.map((it) =>
      line([g.name, it.description].filter(Boolean).join(' — '), round2(it.totalQuantity || 0), measuredUnit(it.dimensions), it.unitRate || 0)));
  } else if (v.type === 'labour') {
    lines = (v.labourItems || []).map((it) => line(['Labour', it.floor].filter(Boolean).join(' — '), 0, 'sq.ft', it.ratePerSqft || 0));
  } else if (v.type === 'full_spec') {
    lines = [line(title, 0, 'sq.ft', v.fullSpecRate || 0)];
  } else if (v.type === 'freeform') {
    const cols = v.freeformColumns || [];
    const money = amountColumn(cols);
    const words = cols.find((c) => c.id !== money?.id && /desc|work|item|particular/i.test(c.name))
      || cols.find((c) => c.id !== money?.id);
    if (money && words) {
      lines = (v.freeformRows || []).flatMap((r) => {
        const amount = readAmount(r.cells[money.id]);
        const description = (r.cells[words.id] || '').trim();
        return amount && description && !/^(grand )?total\b/i.test(description) ? [line(description, 1, '', amount)] : [];
      });
    }
  }
  return { title, lines: lines.length ? lines : [line(title, 1, '', 0)] };
}

/** True when every line is one lump sum: the paper then needs no Qty and Rate columns. */
export function allLumpSum(lines: Pick<CustomerBillLine, 'quantity' | 'unit'>[]): boolean {
  return lines.every((l) => l.quantity === 1 && !l.unit);
}

/** What a payment on a bill is "for", printed on its receipt. No contract value, no balance. */
export function againstBill(bill: { number: string; title: string }): string {
  return `Against bill ${bill.number} — ${bill.title}`;
}

/** The PDF fonts have no ₹, no long dash and no true minus: a missing one prints as nothing. */
export function pdfSafe(text: string): string {
  return text.replace(/₹\s?/g, 'Rs. ').replace(/[\u2012-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u00A0\u202F]/g, ' ').replace(/\u2026/g, '...');
}
