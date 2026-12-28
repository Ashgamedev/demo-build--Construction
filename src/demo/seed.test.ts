/**
 * The demo data must hold together the way the real app would write it.
 *
 * A demo, a tutorial video or a screen recording falls apart the moment a
 * number on one screen disagrees with another - a shop bill marked paid with no
 * money out, a project at 59% on one tab and 51% on the next, a lead that sits
 * on no column. Each check below is one of those, so a later change to seed.ts
 * cannot quietly break a screen nobody happened to open.
 *
 * Rewritten 29 Nov 2026 when the demo moved to the latest builder version (Alpha
 * Engineering's screens, UPGRADES 11-26): it now also proves every new feature has
 * something to show - split days, days with no site, a team paid with money to pay
 * back, one wage payment across three sites, materials, edited / deleted income.
 * The checks use the app's OWN rule functions, so they read the data as the screens do.
 *
 *   npx vitest run src/demo/seed.test.ts
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { store } from './store';
import { seedDemoData } from './seed';
import { computeProjectProgress } from '../lib/progress';
import { partsOf } from '../lib/siteParts';
import { daysWithNoSite } from '../lib/attendanceList';
import { dayPayments } from '../lib/siteLabour';
import { buildWageBalances } from '../lib/ledger';
import { buildWageSplit } from '../lib/wageSplit';
import { buildSiteMaterials, summariseMaterials, STORE_ID } from '../lib/siteMaterials';
import { computeSchedule } from '../lib/cpm';
import { billState, billTotals, stageDues, summariseBills } from '../lib/customerBill';

beforeAll(() => seedDemoData());

const all = (c: string) => store.all(c) as any[];
const sum = (xs: any[], f: (x: any) => number) => xs.reduce((s, x) => s + f(x), 0);

describe('bills to customers (24 Dec 2026)', () => {
  const stateOf = (id: string) => billState(store.get('customerBills', id) as any, all('payments'));

  it('one paid, two part paid, two just raised, one cancelled', () => {
    expect(stateOf('cbill_ramesh_plinth')).toEqual({ status: 'paid', received: 750000, due: 0 });
    expect(stateOf('cbill_ramesh_slab')).toEqual({ status: 'part', received: 350000, due: 400000 });
    expect(stateOf('cbill_beena_kitchen')).toEqual({ status: 'part', received: 200000, due: 170000 });
    expect(stateOf('cbill_jose_slab')).toEqual({ status: 'raised', received: 0, due: 1240000 });
    expect(stateOf('cbill_kavitha_site')).toEqual({ status: 'raised', received: 0, due: 78470 });
    expect(stateOf('cbill_sunrise_twice').status).toBe('cancelled');
  });

  it('Billed / Received / Still due over every bill', () => {
    expect(summariseBills(all('customerBills') as any, all('payments'))).toEqual({ billed: 3888470, received: 2000000, due: 1888470, count: 6 });
  });

  it('the residence received exactly what it did before there were bills', () => {
    expect(sum(all('payments').filter((p) => p.projectId === 'proj_site1' && !p.voided), (p) => p.amount)).toBe(2575000);
  });

  it('every bill agrees with its own latest version, and every version adds up', () => {
    for (const b of all('customerBills')) {
      const versions = store.all(`customerBills/${b.id}/versions`) as any[];
      expect(versions.length).toBe(b.currentVersion);
      expect(versions.find((v) => v.version === b.currentVersion).total).toBe(b.total);
      for (const v of versions) expect(billTotals(v.lines, v.gstMode, v.gstRate).total).toBe(v.total);
    }
  });

  it('a stage bill asks for what the agreement says that stage is', () => {
    for (const b of all('customerBills').filter((x) => x.source.kind === 'stage')) {
      const stage = all('agreementVersions').find((v) => v.agreementId === b.source.agreementId).paymentSchedule.find((s: any) => s.id === b.source.scheduleLineId);
      const first = (store.all(`customerBills/${b.id}/versions`) as any[]).find((v) => v.version === 1);
      expect(first.total).toBe(stage.amount);
    }
  });

  it('Sunrise Godown has exactly one finished stage waiting for its bill (the intro video\'s row 17)', () => {
    const agreement = all('agreementVersions').find((v) => v.agreementId === 'agr_sunrise');
    expect(sum(agreement.paymentSchedule, (l) => l.amount)).toBe(agreement.totalValue);
    expect(sum(agreement.paymentSchedule, (l) => l.percentage)).toBeCloseTo(100, 5);
    const lines = agreement.paymentSchedule.map((line: any) => ({ agreementId: 'agr_sunrise', line }));
    const finished = (store.all('projects/proj_site3/stages') as any[]).filter((s) => s.status === 'Completed');
    expect(finished.map((s) => s.name)).toEqual(['Foundation', 'Structure', 'Brickwork & Plastering', 'Electrical & Plumbing']);
    const payments = all('payments').filter((p) => p.projectId === 'proj_site3');
    const waiting = finished.flatMap((s) => stageDues(s.id, lines, all('customerBills') as any, payments)).filter((d) => d.canBill);
    expect(waiting.map((d) => [d.line.description, d.line.amount])).toEqual([['Electrical and plumbing complete', 295000]]);
    // Its quotation is a real one, with a number the bill can name.
    expect((store.get('quotations', store.get('agreements', 'agr_sunrise')!.quotationId as string) as any).quotationNumber).toMatch(/^TB\/Q\//);
  });

  it('numbers are unique, the counter is on the last one, and each payment is on a bill of its own site', () => {
    const numbers = all('customerBills').map((b) => b.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    const { id: _id, ...counters } = store.get('settings', 'customerBillCounter') as any;
    expect(sum(Object.values(counters), (n) => n)).toBe(numbers.length);
    for (const p of all('payments').filter((x) => x.customerBillId)) {
      const b = store.get('customerBills', p.customerBillId) as any;
      expect(b.projectId).toBe(p.projectId);
      expect(p.customerBillNumber).toBe(b.number);
      expect(p.allocations[0].description).toContain(b.number);
    }
  });
});

describe('every screen opens with data', () => {
  it.each([
    'customers', 'projects', 'leads', 'quotations', 'agreements', 'agreementVersions', 'payments', 'receipts',
    'expenses', 'vendors', 'vendor_bills', 'workforce', 'attendance', 'wagePayments', 'contractorAssignments',
    'contractorActivities', 'contractorPayments', 'supervisorAdvances', 'supervisorSpends', 'publicProjects',
    'notifications', 'users',
    // the latest builder version (29 Nov 2026)
    'workforceCategories', 'payBacks', 'products', 'materialCounts', 'materialTransfers', 'materialReturns',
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

  it('the residence has more than five payments in and out (five shown + "View full list")', () => {
    expect(all('payments').filter((p) => p.projectId === 'proj_site1' && !p.voided).length).toBeGreaterThan(5);
    expect(all('expenses').filter((e) => e.projectId === 'proj_site1').length).toBeGreaterThan(5);
  });
});

describe('the same figure everywhere', () => {
  it("a project's progress is its stages' progress (list, page, Stages tab agree)", () => {
    for (const p of all('projects')) {
      expect(p.progressPercentage).toBe(computeProjectProgress(store.all(`projects/${p.id}/stages`) as any));
    }
  });

  it('a shop bill: paid = its payment lines = the money-out records; amount = items - returns', () => {
    const expenses = all('expenses');
    for (const b of all('vendor_bills')) {
      const lines = sum(b.payments, (p) => p.amount);
      const out = sum(expenses.filter((e) => e.billId === b.id), (e) => e.amount);
      expect(b.paidAmount).toBe(lines);
      expect(out).toBe(lines);
      const returned = sum(all('materialReturns').filter((r) => r.billId === b.id), (r) => r.amount);
      if (b.lineItems) expect(b.amount).toBe(sum(b.lineItems, (l) => l.amount) - returned);
      expect(b.status).toBe(lines <= 0 ? 'Unpaid' : lines >= b.amount ? 'Paid' : 'Partial');
    }
  });

  it('every bill line is tied to a product (so it reaches the site\'s Materials tab)', () => {
    const ids = new Set(all('products').map((p) => p.id));
    for (const b of all('vendor_bills')) for (const l of b.lineItems || []) expect(ids.has(l.productId)).toBe(true);
  });

  it('every wage payment has exactly one money-out record of the same amount, and NO site on either (UPGRADES 26)', () => {
    const expenses = all('expenses');
    for (const w of all('wagePayments')) {
      const e = expenses.filter((x) => x.wagePaymentId === w.id);
      expect(e).toHaveLength(1);
      expect(e[0].amount).toBe(w.amount);
      expect(w.expenseId).toBe(e[0].id);
      expect(w.projectId).toBeUndefined();
      expect(e[0].projectId).toBeUndefined();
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

  it('no project is paid more than its contract; split payments add up', () => {
    for (const p of all('projects')) {
      const pays = all('payments').filter((x) => x.projectId === p.id && !x.voided);
      expect(sum(pays, (x) => x.amount)).toBeLessThanOrEqual(p.agreedValue);
      for (const pay of pays) if (pay.allocations) expect(sum(pay.allocations, (a) => a.amount)).toBe(pay.amount);
    }
  });

  it('receipts: numbers unique, in date order, on the payment too, and never a balance (UPGRADES 17)', () => {
    const rs = all('receipts').sort((a, b) => a.snapshot.date - b.snapshot.date);
    const nums = rs.map((r) => Number(r.receiptNumber.split('/').pop()));
    expect(nums).toEqual(nums.map((_, i) => i + 1));
    for (const r of rs) {
      expect(r.snapshot.remainingBalance).toBeUndefined();
      expect(store.get('payments', r.paymentId)?.receiptNumber).toBe(r.receiptNumber);
    }
  });

  it('one income was edited (its history kept) and one deleted (counts nowhere, receipt cancelled)', () => {
    const edited = all('payments').filter((p) => p.editHistory?.length);
    expect(edited).toHaveLength(1);
    expect(edited[0].editHistory[0].before.amount).not.toBe(edited[0].amount);
    const deleted = all('payments').filter((p) => p.voided);
    expect(deleted).toHaveLength(1);
    expect(deleted[0].amount).toBe(0);
    expect(deleted[0].originalAmount).toBeGreaterThan(0);
    expect(store.get('receipts', deleted[0].receiptId)?.isVoided).toBe(true);
  });

  it("a quotation family's version count and current version are real", () => {
    for (const q of all('quotations')) {
      const versions = store.all(`quotations/${q.id}/versions`);
      expect(versions.length).toBe(q.versionCount);
      expect(versions.some((v) => v.id === q.currentVersionId)).toBe(true);
    }
  });
});

describe('the labour stories the demo shows', () => {
  const ctx = () => {
    const workforce = all('workforce');
    const attendance = all('attendance');
    const wagePayments = all('wagePayments');
    const payBacks = all('payBacks');
    const dayPay = dayPayments({ workforce, attendance, wagePayments });
    return { workforce, attendance, wagePayments, payBacks, dayPay };
  };

  it('attendance is saved the way the app saves it: id <man>_<date>, at midnight', () => {
    for (const a of all('attendance')) {
      expect(a.id).toBe(`${a.workforceId}_${a.date}`);
      const d = new Date(a.date);
      expect(d.getHours() + d.getMinutes() + d.getSeconds() + d.getMilliseconds()).toBe(0);
    }
  });

  it('a team: the men under Saravanan carry his id on every day, and he brings unnamed helpers', () => {
    const { workforce, attendance } = ctx();
    const members = workforce.filter((w) => w.worksUnderId === 'wf_saravanan').map((w) => w.id);
    expect(members.length).toBe(2);
    for (const a of attendance.filter((x) => members.includes(x.workforceId))) expect(a.headId).toBe('wf_saravanan');
    expect(attendance.some((a) => a.workforceId === 'wf_saravanan' && a.unnamedHelpers?.amounts?.length === 2)).toBe(true);
  });

  it('split days: one man\'s day in halves and one in thirds; every day\'s parts add up to the whole', () => {
    const { attendance } = ctx();
    const split = attendance.filter((a) => partsOf(a).length > 1);
    expect(split.some((a) => partsOf(a).length === 2)).toBe(true);
    expect(split.some((a) => partsOf(a).length === 3)).toBe(true);
    for (const a of split) {
      expect(Math.abs(sum(partsOf(a), (p) => p.share) - 1)).toBeLessThan(1e-9);
      expect(a.projectId).toBe(a.siteParts[0].projectId);
    }
  });

  it('days with no site: exactly Hindi Babu\'s three; the office staff\'s no-site day is allowed', () => {
    const { attendance, workforce } = ctx();
    const noSite = daysWithNoSite(attendance, workforce);
    expect(noSite).toHaveLength(3);
    expect(new Set(noSite.map((a) => a.workforceId))).toEqual(new Set(['wf_hindi']));
    expect(attendance.some((a) => a.workforceId === 'wf_priya' && !a.projectId)).toBe(true);
  });

  it('job-price contractors are marked with their men and never a wage', () => {
    const jobs = all('attendance').filter((a) => a.paidByJob);
    expect(jobs.length).toBeGreaterThan(0);
    for (const a of jobs) {
      expect(a.menCount).toBeGreaterThan(0);
      expect(a.wagesEarned).toBeUndefined();
    }
  });

  it('a team payment: shares for his men + the pay-backs it repaid, which are marked paid', () => {
    const team = all('wagePayments').filter((w) => w.teamAllocations?.length && w.payBackIds?.length);
    expect(team.length).toBeGreaterThan(0);
    for (const w of team) {
      for (const id of w.payBackIds) {
        const pb = store.get('payBacks', id)!;
        expect(pb.status).toBe('paid');
        expect(pb.paidByPaymentId).toBe(w.id);
      }
      expect(w.payBackAmount).toBe(sum(w.payBackIds.map((id: string) => store.get('payBacks', id)!), (p) => p.amount));
    }
    expect(all('payBacks').some((p) => p.status === 'owed')).toBe(true);
  });

  it('a head with NO days of his own, only money to pay back (his Pay sheet must open)', () => {
    expect(all('attendance').some((a) => a.workforceId === 'wf_kannan')).toBe(false);
    expect(all('payBacks').filter((p) => p.workforceId === 'wf_kannan' || p.workforceId === 'wf_velu').length).toBeGreaterThan(1);
  });

  it('one wage payment is divided between THREE sites by the days it paid', () => {
    const split = buildWageSplit(ctx());
    const three = [...split.values()].filter((s) => s.sites.filter((x) => x.projectId).length >= 3);
    expect(three.length).toBeGreaterThan(0);
  });

  it("each man's unpaid days add up to what Wages Owed says he is owed", () => {
    const { workforce, attendance, wagePayments, dayPay } = ctx();
    const balances = buildWageBalances({ workforce, attendance, wagePayments });
    for (const b of balances) {
      const unpaid = sum(attendance.filter((a) => a.workforceId === b.workforceId).map((a) => dayPay.get(`${a.workforceId}_${a.date}`)).filter(Boolean), (d) => d!.unpaid);
      if (b.owed > 0) expect(unpaid).toBe(b.owed);
    }
  });
});

describe('materials and money stories', () => {
  it('the handed-over villa shows material never used, and the company store holds what was moved there', () => {
    const args = { bills: all('vendor_bills'), products: all('products'), transfers: all('materialTransfers'), counts: all('materialCounts'), returns: all('materialReturns') };
    const villa = summariseMaterials(buildSiteMaterials({ place: 'proj_site5', ...args }));
    expect(villa.leftValue).toBe(80 * 68); // 120 counted - 40 moved, at Rs. 68 a sq ft
    const store_ = buildSiteMaterials({ place: STORE_ID, ...args });
    expect(store_.some((r) => r.productId === 'prod_vitrified')).toBe(true);
  });

  it('an old one-amount bill is waiting for "Add the items"', () => {
    expect(all('vendor_bills').some((b) => !b.lineItems?.length)).toBe(true);
  });

  it('a loose payment to someone who is owed (offers "Count it against what is owed")', () => {
    const owedTo = new Set(all('contractorAssignments').map((a) => a.workforceId));
    expect(all('expenses').some((e) => owedTo.has(e.payeeId) && !e.contractorPaymentId && !e.wagePaymentId)).toBe(true);
  });
});

describe('ready to film (28 Dec 2026)', () => {
  const plan = (id: string) => store.all(`projects/${id}/schedule`) as any[];

  it('the handover date is the same on Overview and on the Schedule, for every site', () => {
    for (const p of all('projects')) {
      expect(p.expectedCompletion, p.title).toBe(Math.max(...plan(p.id).map((a) => a.baselineFinish)));
    }
    const ramesh = store.get('projects', 'proj_site1') as any;
    const live = computeSchedule(plan('proj_site1'), { projectStart: ramesh.startDate });
    expect(live.projectFinishDate).toBe(ramesh.expectedCompletion);
  });

  it('quotation and receipt numbers carry the year the paper was made in', () => {
    for (const q of all('quotations')) {
      const first = (store.all(`quotations/${q.id}/versions`) as any[]).reduce((a, b) => (a.versionNumber < b.versionNumber ? a : b));
      expect(q.quotationNumber.split('/')[2], q.id).toBe(String(new Date(first.createdAt).getFullYear()));
    }
    for (const r of all('receipts')) {
      expect(r.receiptNumber.split('/')[2]).toBe(String(new Date(store.get('payments', r.paymentId)!.date as number).getFullYear()));
    }
  });

  it('a godown, a clinic and a school are never described as a house', () => {
    const house = /bedroom|kitchen|living|balcony|sit-out|pooja|teak/i;
    const wordsOf = (id: string) => JSON.stringify(store.all(`quotations/${id}/versions`));
    for (const id of ['q_sunrise', 'q_jose', 'q_stmary']) expect(wordsOf(id), id).not.toMatch(house);
    for (const id of ['agr_sunrise', 'agr_jose']) expect(JSON.stringify(store.get('agreements', id)), id).not.toMatch(house);
    expect(wordsOf('q_sunrise')).toMatch(/STEEL COLUMNS AND ROOF TRUSSES/);
    expect(wordsOf('q_ramesh')).toMatch(house);
  });

  it('no shop bill is past due, and one is due within the week', () => {
    const today = new Date().setHours(0, 0, 0, 0);
    const open = all('vendor_bills').filter((b) => b.amount - (b.paidAmount || 0) > 0 && b.dueDate);
    expect(open.filter((b) => b.dueDate < today).map((b) => b.id)).toEqual([]);
    expect(open.some((b) => b.dueDate <= today + 7 * 86400000)).toBe(true);
  });

  it('every material at the residence has been counted', () => {
    const rows = buildSiteMaterials({ place: 'proj_site1', bills: all('vendor_bills'), products: all('products'), transfers: all('materialTransfers'), counts: all('materialCounts'), returns: all('materialReturns') });
    expect(rows.length).toBeGreaterThan(4);
    expect(summariseMaterials(rows).uncounted).toBe(0);
  });

  it("no unfinished stage at the godown is critical, while the residence still shows its critical path", () => {
    const run = (id: string) => computeSchedule(plan(id), { projectStart: (store.get('projects', id) as any).startDate }).activities;
    expect(run('proj_site3').filter((a) => a.stageId && a.isCritical && a.percentComplete < 100).map((a) => a.name)).toEqual([]);
    expect(run('proj_site3').some((a) => a.isCritical && a.percentComplete < 100)).toBe(true);
    expect(run('proj_site1').some((a) => a.stageId && a.isCritical && a.percentComplete < 100)).toBe(true);
  });

  it('the delayed site is still in the demo, below the running ones in the Sites list', () => {
    const order = all('projects').sort((a, b) => b.createdAt - a.createdAt).map((p) => p.id);
    expect((store.get('projects', 'proj_site4') as any).status).toBe('Delayed');
    for (const id of ['proj_site1', 'proj_site2', 'proj_site3']) expect(order.indexOf(id)).toBeLessThan(order.indexOf('proj_site4'));
  });
});

describe('the rules the screens depend on', () => {
  it('every lead sits on a column of the Leads board', () => {
    const board = ['New', 'Contacted', 'Site Visit', 'Quotation Sent', 'Converted'];
    for (const l of all('leads')) expect(board).toContain(l.status);
  });

  it('no real client detail appears anywhere in the demo data', () => {
    const text = JSON.stringify(
      ['customers', 'projects', 'leads', 'vendors', 'workforce', 'users', 'settings', 'quotations', 'receipts', 'agreementVersions', 'expenses', 'payBacks', 'products']
        .map(all),
    );
    for (const bad of [/Deepthi/i, /Vetturnimadam/i, /9003676384/, /9543676384/, /Alpha Engineering/i, /Green Valley/i, /JB Builders/i, /Real View/i]) {
      expect(text).not.toMatch(bad);
    }
  });
});
