/**
 * The demo data must hold together the way the real app would write it.
 *
 * A demo, a tutorial video or a screen recording falls apart the moment a
 * number on one screen disagrees with another - a shop bill marked paid with no
 * money out, a project at 59% on one tab and 51% on the next, a lead that sits
 * on no column. Each check below is one of those, so a later change to seed.ts
 * cannot quietly break a screen nobody happened to open.
 *
 *   npx vitest run src/demo/seed.test.ts
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { store } from './store';
import { seedDemoData } from './seed';
import { computeProjectProgress } from '../lib/progress';
import { isAtSite } from '../lib/siteCrew';

beforeAll(() => seedDemoData());

const all = (c: string) => store.all(c);
const sum = (xs: any[], f: (x: any) => number) => xs.reduce((s, x) => s + f(x), 0);

describe('every screen opens with data', () => {
  it.each([
    'customers', 'projects', 'leads', 'quotations', 'agreements', 'agreementVersions', 'payments', 'receipts',
    'expenses', 'vendors', 'vendor_bills', 'workforce', 'attendance', 'wagePayments', 'contractorAssignments',
    'contractorActivities', 'contractorPayments', 'supervisorAdvances', 'supervisorSpends', 'publicProjects',
    'notifications', 'users',
  ])('%s is not empty', (c) => expect(all(c).length).toBeGreaterThan(0));

  it('company profile and number counters exist', () => {
    expect(store.get('settings', 'companyProfile')?.name).toBeTruthy();
    expect(store.get('settings', 'quotationCounter')?.current).toBe(all('quotations').length);
    expect(store.get('settings', 'receiptCounter')?.current).toBe(all('receipts').length);
  });

  it('every project has stages, and every running one a schedule', () => {
    for (const p of all('projects')) {
      expect(store.all(`projects/${p.id}/stages`).length).toBe(5);
      expect(store.all(`projects/${p.id}/schedule`).length).toBeGreaterThan(0);
    }
  });
});

describe('the same figure everywhere', () => {
  it("a project's progress is its stages' progress (list, page, Stages tab agree)", () => {
    for (const p of all('projects')) {
      expect(p.progressPercentage).toBe(computeProjectProgress(store.all(`projects/${p.id}/stages`) as any));
    }
  });

  it('a shop bill: paid amount = its payment lines = the money-out records', () => {
    const expenses = all('expenses');
    for (const b of all('vendor_bills')) {
      const lines = sum(b.payments, (p) => p.amount);
      const out = sum(expenses.filter((e) => e.billId === b.id), (e) => e.amount);
      expect(b.paidAmount).toBe(lines);
      expect(out).toBe(lines);
      expect(b.amount).toBe(sum(b.lineItems, (l) => l.amount));
      expect(b.status).toBe(lines <= 0 ? 'Unpaid' : lines >= b.amount ? 'Paid' : 'Partial');
    }
  });

  it('every wage payment has exactly one money-out record of the same amount', () => {
    const expenses = all('expenses');
    for (const w of all('wagePayments')) {
      const e = expenses.filter((x) => x.wagePaymentId === w.id);
      expect(e).toHaveLength(1);
      expect(e[0].amount).toBe(w.amount);
      expect(w.expenseId).toBe(e[0].id);
    }
  });

  it('every contractor payment has exactly one linked money-out record (Finance sees it once)', () => {
    const expenses = all('expenses');
    for (const p of all('contractorPayments')) {
      const e = expenses.filter((x) => x.contractorPaymentId === p.id);
      expect(e).toHaveLength(1);
      expect(e[0].amount).toBe(p.amount);
      expect(p.expenseId).toBe(e[0].id);
    }
  });

  it("a contractor's total paid is the sum of his payments", () => {
    for (const a of all('contractorAssignments')) {
      expect(a.totalPaid).toBe(sum(all('contractorPayments').filter((p) => p.assignmentId === a.id), (p) => p.amount));
    }
  });

  it('no project is paid more than its contract, and receipts count down correctly', () => {
    const receipts = all('receipts');
    for (const p of all('projects')) {
      const pays = all('payments').filter((x) => x.projectId === p.id).sort((a, b) => a.date - b.date);
      expect(sum(pays, (x) => x.amount)).toBeLessThanOrEqual(p.agreedValue);
      let paid = 0;
      for (const pay of pays) {
        paid += pay.amount;
        const r = receipts.find((x) => x.id === pay.receiptId)!;
        expect(r.snapshot.remainingBalance).toBe(p.agreedValue - paid);
        if (pay.allocations) expect(sum(pay.allocations, (a) => a.amount)).toBe(pay.amount);
      }
    }
  });

  it('receipt numbers are unique and run in date order', () => {
    const rs = all('receipts').sort((a, b) => a.snapshot.date - b.snapshot.date);
    const nums = rs.map((r) => Number(r.receiptNumber.split('/').pop()));
    expect(nums).toEqual(nums.map((_, i) => i + 1));
  });

  it("a quotation family's version count and current version are real", () => {
    for (const q of all('quotations')) {
      const versions = store.all(`quotations/${q.id}/versions`);
      expect(versions.length).toBe(q.versionCount);
      expect(versions.some((v) => v.id === q.currentVersionId)).toBe(true);
    }
  });
});

describe('the rules the screens depend on', () => {
  it('attendance is stored at midnight - the Daily Entry screen looks days up by it', () => {
    for (const a of all('attendance')) {
      const d = new Date(a.date);
      expect(d.getHours() + d.getMinutes() + d.getSeconds() + d.getMilliseconds()).toBe(0);
    }
  });

  it('nobody is marked at a site he is not on (who-is-at-this-site rule)', () => {
    const projects = all('projects');
    const assignments = all('contractorAssignments');
    for (const a of all('attendance')) {
      const p = projects.find((x) => x.id === a.projectId);
      expect(isAtSite(a.workforceId, p as any, assignments as any)).toBe(true);
    }
  });

  it('every lead sits on a column of the Leads board', () => {
    const board = ['New', 'Contacted', 'Site Visit', 'Quotation Sent', 'Converted'];
    for (const l of all('leads')) expect(board).toContain(l.status);
  });

  it('no real client detail appears anywhere in the demo data', () => {
    const text = JSON.stringify(
      ['customers', 'projects', 'leads', 'vendors', 'workforce', 'users', 'settings', 'quotations', 'receipts', 'agreementVersions', 'expenses'].map(all),
    );
    for (const bad of [/Deepthi/i, /Vetturnimadam/i, /9003676384/, /9543676384/]) expect(text).not.toMatch(bad);
  });
});
