/**
 * MATERIALS AT A SITE — bought, moved, sent back, used, and what is still lying there.
 *
 * Ashwath, 13 Nov 2026: a site must show "the materials purchased, the materials
 * that are being used and the materials which are not used", and what is left
 * unused at the end of the job must show up as money, by itself.
 *
 * HOW "USED" IS KNOWN (his answer, 13 Nov): nobody types daily usage - that does
 * not get done on a real site. Someone COUNTS WHAT IS LEFT, whenever they like,
 * and everything else is worked out:
 *
 *     left now  = the last count  + what arrived after it - what left after it
 *     used      = everything in   - everything out        - left now
 *
 * Until a material has been counted at a site, "used" and "left" are UNKNOWN and
 * the screen says "not counted" - it never guesses. Guessing "all of it is still
 * there" would turn every uncounted site into a pile of wasted money on the day
 * it is closed.
 *
 * A place is a site, or the COMPANY STORE (`STORE_ID`) - the yard leftover goes
 * to. A purchase with no site is bought into the store. Moving material carries
 * its cost with it at the average rate it was bought at, so the site that
 * actually used the cement pays for the cement.
 *
 * A purchase line is tied to its product by `productId`. Lines saved before that
 * existed carry only the typed name: they are matched by name where it is exact,
 * and otherwise still listed under what was typed - never dropped.
 *
 * Pure functions, no Firebase: `npm run test:materials`.
 */
import type { MaterialCount, MaterialReturn, MaterialTransfer, Product, VendorBill } from '../types';

/** The company's own store / yard. Not a project, so it has a fixed id. */
export const STORE_ID = '__store__';
export const STORE_NAME = 'Company store';

/** Where a record belongs: its site, or the store when it has none. */
export const placeOf = (projectId?: string | null) => projectId || STORE_ID;

/** Firestore hands back a Timestamp on new records and a number on old ones (F6). */
export function millis(v: unknown): number {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object') {
    const o = v as { toMillis?: () => number; seconds?: number };
    if (typeof o.toMillis === 'function') return o.toMillis();
    if (typeof o.seconds === 'number') return o.seconds * 1000;
  }
  return 0;
}

const norm = (s?: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** One material at one place. Quantities are in the product's own unit. */
export interface MaterialRow {
  /** productId when the line is tied to a product, else `name::<typed name>`. */
  key: string;
  productId?: string;
  name: string;
  unit: string;
  /** False = an old purchase line that matches no product. Counted as money only. */
  linked: boolean;
  boughtQty: number;
  boughtAmount: number;
  movedInQty: number;
  movedInAmount: number;
  movedOutQty: number;
  movedOutAmount: number;
  returnedQty: number;
  /** Average cost of one unit here: everything that came in, over its quantity. */
  avgRate: number;
  /** in - out, by the books. What should be here if nothing had been used. */
  bookQty: number;
  counted: boolean;
  lastCountDate?: number;
  lastCountQty?: number;
  /** Null until this material has been counted here. */
  leftQty: number | null;
  usedQty: number | null;
  leftValue: number | null;
  /** The count found MORE than the books say could be there. */
  overCount: boolean;
}

interface Flow { at: number; made: number; qty: number }

/** Is event `e` after count `c`? Same day: whichever was entered later wins. */
/**
 * Calendar day in local time. A bill's date is saved as UTC midnight (05:30 in
 * India) and a count's as local midnight, so comparing raw timestamps made a bill
 * dated the SAME day look 5½ hours later than the count and added it on top
 * (found on screen 13 Nov 2026: counted 30 bags left, the site showed 130).
 */
const dayOf = (ms: number) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/** Happened after the count: a later day, or the same day but entered later. */
const after = (e: { at: number; made: number }, c: { at: number; made: number }) => {
  const de = dayOf(e.at), dc = dayOf(c.at);
  return de > dc || (de === dc && e.made > c.made);
};

export function productKeyOfLine(
  line: { productId?: string; description?: string },
  products: Product[],
): { key: string; product?: Product } {
  if (line.productId) {
    const p = products.find((x) => x.id === line.productId);
    // The stored link wins even if the product is not (yet) in the list - the
    // list may still be loading, or the product was deleted. Without this the
    // site flashed "Cement - not in the Products list" while loading (13 Nov 2026).
    return p ? { key: p.id, product: p } : { key: line.productId };
  }
  const byName = products.find((p) => norm(p.name) === norm(line.description));
  if (byName) return { key: byName.id, product: byName };
  return { key: 'name::' + norm(line.description) };
}

export function buildSiteMaterials(params: {
  /** A project id, or STORE_ID. */
  place: string;
  bills: VendorBill[];
  products: Product[];
  transfers: MaterialTransfer[];
  counts: MaterialCount[];
  returns?: MaterialReturn[];
}): MaterialRow[] {
  const { place, bills, products, transfers, counts, returns = [] } = params;
  const rows = new Map<string, MaterialRow>();
  const ins = new Map<string, Flow[]>();
  const outs = new Map<string, Flow[]>();

  const rowFor = (key: string, name: string, unit: string, productId?: string): MaterialRow => {
    let r = rows.get(key);
    if (!r) {
      r = {
        key, productId, name, unit, linked: !!productId,
        boughtQty: 0, boughtAmount: 0, movedInQty: 0, movedInAmount: 0,
        movedOutQty: 0, movedOutAmount: 0, returnedQty: 0,
        avgRate: 0, bookQty: 0, counted: false,
        leftQty: null, usedQty: null, leftValue: null, overCount: false,
      };
      rows.set(key, r);
    }
    if (!r.unit && unit) r.unit = unit;
    return r;
  };
  const push = (m: Map<string, Flow[]>, key: string, f: Flow) => {
    const list = m.get(key);
    if (list) list.push(f); else m.set(key, [f]);
  };

  // ---- bought: the lines on bills raised for this place -------------------
  for (const b of bills) {
    if (placeOf(b.projectId) !== place) continue;
    for (const line of b.lineItems || []) {
      const qty = Number(line.quantity) || 0;
      if (!line.description && !line.productId) continue;
      const { key, product } = productKeyOfLine(line, products);
      const r = rowFor(key, product?.name || line.description || 'Unnamed item', product?.unit || line.unit || '', product?.id || line.productId);
      r.boughtQty += qty;
      r.boughtAmount += Number(line.amount) || 0;
      push(ins, key, { at: b.date, made: millis(b.createdAt), qty });
    }
  }

  // ---- moved between places ------------------------------------------------
  for (const t of transfers) {
    if (t.voided) continue;
    if (t.toSite === place) {
      const r = rowFor(t.productId, t.productName, t.unit || '', t.productId);
      r.movedInQty += t.quantity;
      r.movedInAmount += t.amount || 0;
      push(ins, t.productId, { at: t.date, made: millis(t.createdAt), qty: t.quantity });
    }
    if (t.fromSite === place) {
      const r = rowFor(t.productId, t.productName, t.unit || '', t.productId);
      r.movedOutQty += t.quantity;
      r.movedOutAmount += t.amount || 0;
      push(outs, t.productId, { at: t.date, made: millis(t.createdAt), qty: t.quantity });
    }
  }

  // ---- sent back to the shop (quantity; the money is already off the bill) --
  for (const ret of returns) {
    if (ret.voided || !ret.productId || !ret.quantity) continue;
    if (placeOf(ret.projectId) !== place) continue;
    const r = rowFor(ret.productId, ret.productName || 'Unnamed item', ret.unit || '', ret.productId);
    r.returnedQty += ret.quantity;
    push(outs, ret.productId, { at: ret.date, made: millis(ret.createdAt), qty: ret.quantity });
  }

  // ---- counted ---------------------------------------------------------------
  const lastCount = new Map<string, MaterialCount>();
  for (const c of counts) {
    if (c.voided || c.projectId !== place) continue;
    const prev = lastCount.get(c.productId);
    const cur = { at: c.date, made: millis(c.createdAt) };
    if (!prev || after(cur, { at: prev.date, made: millis(prev.createdAt) })) lastCount.set(c.productId, c);
    rowFor(c.productId, c.productName, c.unit || '', c.productId);
  }

  for (const r of rows.values()) {
    const totalIn = r.boughtQty + r.movedInQty;
    const totalOut = r.movedOutQty + r.returnedQty;
    r.avgRate = totalIn > 0 ? (r.boughtAmount + r.movedInAmount) / totalIn : 0;
    r.bookQty = totalIn - totalOut;

    const c = r.productId ? lastCount.get(r.productId) : undefined;
    if (c) {
      const at = { at: c.date, made: millis(c.createdAt) };
      const inAfter = (ins.get(r.key) || []).filter((f) => after(f, at)).reduce((s, f) => s + f.qty, 0);
      const outAfter = (outs.get(r.key) || []).filter((f) => after(f, at)).reduce((s, f) => s + f.qty, 0);
      const left = c.quantityLeft + inAfter - outAfter;
      r.counted = true;
      r.lastCountDate = c.date;
      r.lastCountQty = c.quantityLeft;
      r.leftQty = Math.max(0, left);
      // More counted than could be there: something was bought and never
      // entered. Never show "used" as a negative number - flag it instead.
      r.overCount = r.leftQty > r.bookQty + 1e-9;
      r.usedQty = Math.max(0, r.bookQty - r.leftQty);
      r.leftValue = Math.round(r.leftQty * r.avgRate);
    }
  }

  return [...rows.values()].sort((a, b) =>
    (b.boughtAmount + b.movedInAmount) - (a.boughtAmount + a.movedInAmount) || a.name.localeCompare(b.name));
}

/** How much of a material can leave a place right now. */
export function availableQty(row: MaterialRow | undefined): number {
  if (!row) return 0;
  return Math.max(0, row.counted && row.leftQty !== null ? row.leftQty : row.bookQty);
}

export interface MaterialsSummary {
  /** Value of everything counted and still lying here. */
  leftValue: number;
  /** Materials that have never been counted here but have stock on the books. */
  uncounted: number;
  /** Value on the books of what has never been counted. Unknown, not wasted. */
  uncountedValue: number;
}

export function summariseMaterials(rows: MaterialRow[]): MaterialsSummary {
  let leftValue = 0;
  let uncounted = 0;
  let uncountedValue = 0;
  for (const r of rows) {
    if (r.counted) leftValue += r.leftValue || 0;
    else if (r.linked && r.bookQty > 0) {
      uncounted += 1;
      uncountedValue += Math.round(r.bookQty * r.avgRate);
    }
  }
  return { leftValue, uncounted, uncountedValue };
}
