/**
 * Demo dataset — "Thiran Builders & Developers", an invented Nagercoil builder.
 *
 * EVERYTHING HERE IS INVENTED. No real customer, site, worker, shop, phone
 * number or rupee figure from any client appears in this file. The brand itself
 * is invented too (Ashwath, 31 Oct 2026) so the demo can be shown in public
 * videos; see rebrand.cjs.
 *
 * Rebuilt 31 Oct 2026 so that EVERY screen opens full - for sales demos, for
 * tutorial videos and for screen recordings. What each screen gets:
 *
 *   Dashboard / Finance   7 projects' money in and out, salaries, office costs
 *   Leads                 11 enquiries across every stage, Won and Lost included
 *   Customers             8, each with projects, quotations and payments
 *   Quotations            10 families in all four kinds, several with versions
 *   Agreements            4 (signed, sent for signing, letter-pad)
 *   Projects              3 running, 1 delayed, 1 about to start, 2 handed over
 *                         - schedule/Gantt, stages, staff, contractors, plans,
 *                         spend per shop, budget vs profit
 *   Case Studies          the 2 handed-over projects, published
 *   Workforce             13 people: staff on salary, masons and helpers on a
 *                         day rate, contractors
 *   Attendance            three weeks, by site, start-of-day dates (the screen
 *                         looks days up by midnight); TODAY marked only at the
 *                         first site so marking a day can be shown live
 *   Purchases / Shops     7 shops, 16 bills: paid, part-paid, due this week,
 *                         later, cash (none overdue); one handover split across two bills
 *   Settlements           wages owed, shop dues, contractor balances
 *   Supervisor            an advance with part of it not yet accounted for
 *
 * Dates are relative to today (never fixed), so the demo always looks current.
 * Money that is linked is kept consistent: every shop payment, wage payment and
 * contractor payment also has its Expense, exactly as the app writes them.
 */

import { store } from './store';
import { OWNER_UID, OWNER_EMAIL, OWNER_NAME } from './auth';
import { seedProjectSchedule, ScheduleSeedProject } from './scheduleSeed';
// The demo's own invented name - see rebrand.cjs, which sets it.
import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';
import { againstBill, billNumber, billSeries, billTotals, financialYear, lineAmount, linesFromStage } from '../lib/customerBill';
import type { CustomerBillGst } from '../types';

type Rec = Record<string, any>;

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const now = Date.now();
const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/** Midnight, n days from today. Attendance is looked up by exactly this value. */
const day = (n: number) => startOfDay(now + n * DAY);
/** A time of day, n days from today - for records a person entered. */
const at = (n: number, hour = 11) => day(n) + hour * HOUR;
/** Kept for the schedule seed, which works in whole days from now. */
const days = (n: number) => now + n * DAY;

const YEAR = new Date().getFullYear();
/** A paper carries the year it was made in, not today's: in January an old one must not read as new. */
const yearOf = (ts: number) => new Date(ts).getFullYear();
const pad4 = (n: number) => n.toString().padStart(4, '0');

// --- the company ------------------------------------------------------------

export const COMPANY = {
  name: DEFAULT_COMPANY_NAME,
  address: 'No. 18, Court Road, Nagercoil\nKanyakumari District - 629 001',
  proprietor: 'Er. Vasanth Kumar, B.E.',
  mobileNumbers: '98765 43210, 04652 200 100',
  signatureUrl: '/images/signature.png',
  signQuotationsByDefault: true,
  signAgreementsByDefault: false,
  savedMeasurementColumns: ['Ref', 'Remarks'],
};

/** Who can sign in to the demo (any password). Shown in the demo's CLAUDE.md. */
export const DEMO_LOGINS = {
  owner: OWNER_EMAIL,
  office: 'priya@thiranbuilders.demo',
  supervisor: 'murugan@thiranbuilders.demo',
};

const ACTOR = { createdBy: OWNER_UID, createdByName: OWNER_NAME, updatedBy: OWNER_UID, updatedByName: OWNER_NAME };

// --- people -------------------------------------------------------------------

const customers = [
  { id: 'cust_ramesh', name: 'Ramesh & Latha', phone: '94421 66710', email: 'ramesh.latha@demo.local', billingAddress: 'Plot 14, Vadasery Extension, Nagercoil', since: -130, leadId: 'lead_ramesh' },
  { id: 'cust_jose', name: 'Dr. Jose Mathew', phone: '98940 21188', email: 'drjose@demo.local', billingAddress: 'Parvathipuram Main Road, Nagercoil', since: -95 },
  { id: 'cust_sunrise', name: 'Sunrise Enterprises', phone: '04652 244 190', email: 'accounts@sunrise.demo', billingAddress: 'Industrial Estate, Kottar, Nagercoil', since: -170 },
  { id: 'cust_beena', name: 'Beena Thomas', phone: '99447 30256', billingAddress: 'Near CSI Church, Thuckalay', since: -160 },
  { id: 'cust_priya', name: 'Priya & Arun Raj', phone: '97900 31847', email: 'priya.arun@demo.local', billingAddress: 'Asaripallam Road, Nagercoil', since: -480 },
  { id: 'cust_stmary', name: "St. Mary's Matric School", phone: '04652 228 415', email: 'office@stmarys.demo', billingAddress: 'Colachel Road, Eraniel', since: -560 },
  { id: 'cust_kavitha', name: 'Kavitha Selvaraj', phone: '90039 67124', email: 'kavitha.s@demo.local', billingAddress: 'Kanyakumari Main Road, Suchindram', since: -40, leadId: 'lead_kavitha' },
  { id: 'cust_anand', name: 'Anand Krishnan', phone: '94425 71903', billingAddress: 'Ozhuginasery, Nagercoil', since: -18, leadId: 'lead_anand' },
];

const W = {
  murugan: 'wf_murugan', ganesan: 'wf_ganesan', priya: 'wf_priya',
  saravanan: 'wf_saravanan', raja: 'wf_raja', joseph: 'wf_joseph',
  bala: 'wf_bala', arumugam: 'wf_arumugam', selvi: 'wf_selvi', lakshmi: 'wf_lakshmi',
  kumar: 'wf_kumar', stephen: 'wf_stephen', mani: 'wf_mani',
  // Added 29 Nov 2026 with the latest builder version (all invented):
  hindi: 'wf_hindi',     // a coolie whose three old days were saved with no site
  kannan: 'wf_kannan',   // a head with NO days of his own - only money to pay back
  velu: 'wf_velu',       // comes under Kannan (his lorry driver)
};

/** The owner's own list of lines of work (Workforce -> categories). */
const CAT = { mason: 'cat_mason', helper: 'cat_helper', steel: 'cat_steel', electrical: 'cat_electrical', plumbing: 'cat_plumbing', painting: 'cat_painting', transport: 'cat_transport' };
const categories: Rec[] = [
  { id: CAT.mason, name: 'Mason' }, { id: CAT.helper, name: 'Helper' }, { id: CAT.steel, name: 'Bar bending' },
  { id: CAT.electrical, name: 'Electrical' }, { id: CAT.plumbing, name: 'Plumbing' }, { id: CAT.painting, name: 'Painting' },
  { id: CAT.transport, name: 'Transport' },
];

const workforce: Rec[] = [
  { id: W.murugan, name: 'Murugan P', phone: '94430 11278', type: 'Site Staff', trade: 'Site Supervisor', monthlySalary: 28000, joined: -900, upiId: 'murugan.p@okdemo', idProofType: 'Aadhaar', idProofNumber: 'XXXX XXXX 4412' },
  { id: W.ganesan, name: 'Ganesan R', phone: '98432 70915', type: 'Site Staff', trade: 'Site Engineer', monthlySalary: 32000, joined: -420, upiId: 'ganesan.r@okdemo', idProofType: 'PAN', idProofNumber: 'XXXXX1234X' },
  { id: W.priya, name: 'Priya S', phone: '90036 22918', type: 'Permanent Employee', trade: 'Office Manager', monthlySalary: 18000, joined: -610 },
  // A TEAM, the way builders here work: Saravanan is paid by the day and brings his
  // own men - Bala and Selvi by name, and on most days one or two more whose names
  // nobody writes down (unnamed helpers, each on his own amount). One Saturday
  // payment to Saravanan covers the whole team.
  { id: W.saravanan, name: 'Saravanan K', phone: '98421 55093', type: 'Subcontractor', trade: 'Head Mason', categoryId: CAT.mason, payBasis: 'daily', dailyWage: 1100, joined: -1200 },
  { id: W.raja, name: 'Raja M', phone: '97866 41092', type: 'Coolie', trade: 'Mason', categoryId: CAT.mason, payBasis: 'daily', dailyWage: 1000, joined: -700 },
  { id: W.joseph, name: 'Joseph A', phone: '96003 18275', type: 'Coolie', trade: 'Bar Bender', categoryId: CAT.steel, payBasis: 'daily', dailyWage: 950, joined: -350 },
  { id: W.bala, name: 'Bala Subramani', phone: '90031 74412', type: 'Coolie', trade: 'Helper', categoryId: CAT.helper, worksUnderId: W.saravanan, payBasis: 'daily', dailyWage: 750, joined: -500 },
  { id: W.arumugam, name: 'Arumugam S', phone: '97865 20117', type: 'Coolie', trade: 'Helper', categoryId: CAT.helper, payBasis: 'daily', dailyWage: 750, joined: -260 },
  { id: W.selvi, name: 'Selvi R', phone: '90475 88221', type: 'Coolie', trade: 'Helper (Chithal)', categoryId: CAT.helper, worksUnderId: W.saravanan, payBasis: 'daily', dailyWage: 650, joined: -310 },
  { id: W.lakshmi, name: 'Lakshmi V', phone: '', type: 'Coolie', trade: 'Helper (Chithal)', categoryId: CAT.helper, payBasis: 'daily', dailyWage: 650, joined: -120, notes: 'No phone - message through Raja.' },
  { id: W.hindi, name: 'Hindi Babu', phone: '', type: 'Coolie', trade: 'Helper', categoryId: CAT.helper, payBasis: 'daily', dailyWage: 850, joined: -20, notes: 'Came with the steel gang. Three of his first days were saved with no site.' },
  { id: W.kumar, name: 'Kumar M', phone: '94879 61130', type: 'Contractor', trade: 'Electrical', categoryId: CAT.electrical, payBasis: 'contract', joined: -800, upiId: 'kumarelectricals@okdemo' },
  { id: W.stephen, name: 'Stephen D', phone: '99940 25516', type: 'Contractor', trade: 'Plumbing', categoryId: CAT.plumbing, payBasis: 'contract', joined: -380 },
  { id: W.mani, name: 'Mani T', phone: '95008 73341', type: 'Subcontractor', trade: 'Painting', categoryId: CAT.painting, payBasis: 'contract', joined: -640 },
  // A material agent who sends lorries: no days of his own, only money he and his
  // driver spent for us (To Pay Back). His Pay sheet must still open (UPGRADES 24).
  { id: W.kannan, name: 'Kannan K', phone: '94422 61873', type: 'Contractor', trade: 'Lorry & material agent', categoryId: CAT.transport, joined: -200 },
  { id: W.velu, name: 'Velu (driver)', phone: '90437 15528', type: 'Contractor', trade: 'Lorry driver', categoryId: CAT.transport, worksUnderId: W.kannan, joined: -200 },
];
const wfName = (id: string) => workforce.find((w) => w.id === id)!.name as string;

// Credit days are set so that NO open bill is past due (Business Director, 28 Dec 2026: no red
// "overdue" in the videos); one of Ganapathy's falls due this week, in amber. seed.test.ts holds this.
const vendors: Rec[] = [
  { id: 'ven_amman', name: 'Amman Cement Depot', phone: '04652 231 447', category: 'Cement', address: 'Vadasery, Nagercoil', defaultCreditDays: 30 },
  { id: 'ven_ganapathy', name: 'Ganapathy Steels', phone: '94420 58831', category: 'Steel (TMT)', address: 'Kottar, Nagercoil', defaultCreditDays: 60 },
  { id: 'ven_kanya', name: 'Kanya Blue Metals', phone: '98430 71120', category: 'M-sand & jelly', address: 'Boothapandi', defaultCreditDays: 45 },
  { id: 'ven_sri', name: 'Sri Balaji Hardware', phone: '94421 90032', category: 'Hardware & fittings', address: 'Kottar, Nagercoil', defaultCreditDays: 7 },
  { id: 'ven_deepa', name: 'Deepa Electricals', phone: '99446 20871', category: 'Electrical', address: 'Nagercoil Junction', defaultCreditDays: 30 },
  { id: 'ven_royal', name: 'Royal Tiles & Sanitary', phone: '97872 40163', category: 'Tiles & sanitary', address: 'WCC Road, Nagercoil', defaultCreditDays: 15 },
  { id: 'ven_timber', name: 'Velmurugan Timber Mart', phone: '94433 81720', category: 'Wood & doors (cash)', address: 'Thuckalay', defaultCreditDays: 0, notes: 'Cash only - no credit.' },
];

// --- projects -------------------------------------------------------------------

const STAGE_NAMES = ['Foundation', 'Structure', 'Brickwork & Plastering', 'Electrical & Plumbing', 'Finishing'];

interface ProjectSeed {
  id: string; customerId: string; title: string; type: string; siteAddress: string; scope: string;
  agreedValue: number; allocated: number; status: string;
  start: number; due: number; completed?: number;
  /** Days from today the site was opened in the system, when not ten days before work began. The Sites list is newest first. */
  opened?: number;
  history?: { amount: number; reason: string; d: number }[];
  crew: string[];
  schedule?: Omit<ScheduleSeedProject, 'id' | 'start' | 'due'>;
}

const projects: ProjectSeed[] = [
  {
    id: 'proj_site1', customerId: 'cust_ramesh', title: 'Ramesh Residence — 3BHK', type: 'Residential',
    siteAddress: 'Plot 14, Vadasery Extension, Nagercoil', scope: 'Ground + 1 floor residence, 1,850 sq ft, with portico and sit-out',
    agreedValue: 3850000, allocated: 3100000, status: 'In Progress', start: days(-96), due: days(74),
    history: [{ amount: 3750000, reason: 'Original agreement', d: -100 }, { amount: 3850000, reason: 'Portico and front sit-out added', d: -34 }],
    crew: [W.murugan, W.saravanan, W.bala, W.selvi, W.joseph],
    schedule: { template: 'build' },
  },
  {
    id: 'proj_site2', customerId: 'cust_jose', title: 'Dr. Jose — Clinic Building', type: 'Commercial',
    siteAddress: 'Parvathipuram Main Road, Nagercoil', scope: 'Two-storey clinic with parking, 2,400 sq ft',
    agreedValue: 6200000, allocated: 5050000, status: 'In Progress', start: days(-58), due: days(122),
    crew: [W.ganesan, W.raja, W.arumugam, W.lakshmi, W.joseph],
    schedule: { template: 'build' },
  },
  {
    id: 'proj_site3', customerId: 'cust_sunrise', title: 'Sunrise Godown', type: 'Commercial',
    siteAddress: 'Industrial Estate, Kottar', scope: 'Steel-roofed storage godown with office block, 2,950 sq ft',
    agreedValue: 2950000, allocated: 2380000, status: 'In Progress', start: days(-140), due: days(26),
    crew: [W.murugan, W.saravanan, W.bala],
    schedule: { template: 'godown' },
  },
  {
    id: 'proj_site4', customerId: 'cust_beena', title: 'Beena House — Renovation', type: 'Interior',
    siteAddress: 'Near CSI Church, Thuckalay', scope: 'Kitchen, two bathrooms and flooring renovation',
    agreedValue: 890000, allocated: 660000, status: 'Delayed', start: days(-72), due: days(-8), opened: -158,
    crew: [W.raja, W.lakshmi],
    // The delayed site. One late activity on the critical path, and the
    // handover date moves on its own - the demo's sharpest moment. Opened in the system at
    // the first enquiry, so it stands below the running sites in the Sites list.
    schedule: { template: 'renovation', delay: { key: 'replaster', workingDaysLate: 14, reason: 'Waterproofing failed inspection — bathroom slab re-done' } },
  },
  {
    id: 'proj_site5', customerId: 'cust_priya', title: 'Priya & Arun — Villa', type: 'Residential',
    siteAddress: 'Asaripallam Road, Nagercoil', scope: 'Ground + 1 floor villa, 2,100 sq ft, handed over with 1-year warranty',
    agreedValue: 3200000, allocated: 2600000, status: 'Completed', start: days(-470), due: days(-120), completed: days(-112),
    crew: [W.saravanan],
    schedule: { template: 'build' },
  },
  {
    id: 'proj_site6', customerId: 'cust_stmary', title: "St. Mary's — Classroom Block", type: 'Commercial',
    siteAddress: 'Colachel Road, Eraniel', scope: 'Single-storey block of 6 classrooms with staff room and toilets, 4,600 sq ft',
    agreedValue: 5400000, allocated: 4500000, status: 'Completed', start: days(-540), due: days(-260), completed: days(-255),
    crew: [W.raja],
    schedule: { template: 'build', singleStorey: true },
  },
  {
    id: 'proj_site7', customerId: 'cust_kavitha', title: 'Kavitha Residence — Suchindram', type: 'Residential',
    siteAddress: 'Kanyakumari Main Road, Suchindram', scope: 'Ground + 1 residence, 2,250 sq ft — agreement sent, work starts in two weeks',
    agreedValue: 4500000, allocated: 3700000, status: 'Planning', start: days(12), due: days(300),
    crew: [],
    schedule: { template: 'build' },
  },
];

// --- leads ----------------------------------------------------------------------
// Only the five statuses the Leads board has columns for (pages/Leads STAGES):
// any other status would put the lead on no column at all.

const leads: Rec[] = [
  { id: 'lead_new1', name: 'Suresh Babu', phone: '90032 84471', source: 'Referral', workType: 'First floor addition', cat: 'residential', addr: 'Krishnancoil', req: 'Adding a first floor over the existing house, about 1,100 sq ft', budget: 1750000, status: 'New', follow: 0, notes: 'Referred by Ramesh (Vadasery site).' },
  { id: 'lead_new2', name: 'Mohamed Rafi', phone: '98947 21630', source: 'Website', workType: 'Shop + upstairs house', cat: 'commercial', addr: 'Kottar Bazaar', req: 'Ground floor shop, family house above', budget: 3400000, status: 'Contacted', follow: 1, notes: 'Wants to see a finished commercial job first - take him to Sunrise Godown.' },
  { id: 'lead_fu', name: 'Velmurugan Traders', phone: '04652 277 316', source: 'Walk-in', workType: 'Shop interior', cat: 'commercial', addr: 'Vadasery Main Road', req: 'Retail shop fit-out, 900 sq ft', budget: 1150000, status: 'Contacted', follow: 2, notes: 'Decision after Deepavali.' },
  { id: 'lead_visit', name: 'Fathima Beevi', phone: '98942 30017', source: 'Instagram', workType: 'Compound wall & gate', cat: 'residential', addr: 'Ramanputhur', req: '180 running feet compound wall with MS gate', budget: 480000, status: 'Site Visit', follow: 1, notes: 'Site visit tomorrow 10 am - take the measuring wheel.' },
  { id: 'lead_visited', name: 'Rev. Fr. Antony', phone: '94431 76025', source: 'Referral', workType: 'Parish hall extension', cat: 'commercial', addr: 'Kottar', req: 'Hall extension, 1,600 sq ft, sheet roof', budget: 2600000, status: 'Site Visit', follow: 3, notes: "Referred by St. Mary's School. Measurements taken." },
  { id: 'lead_prep', name: 'Dr. Meena Sundar', phone: '99943 58102', source: 'Referral', workType: 'Dental clinic interior', cat: 'commercial', addr: 'Court Road, Nagercoil', req: 'Two-chair clinic interior, false ceiling, flooring', budget: 950000, status: 'Site Visit', follow: 2, notes: 'Wants two options - laminate and veneer.' },
  { id: 'lead_anand', name: 'Anand Krishnan', phone: '94425 71903', source: 'Referral', workType: 'New house construction', cat: 'residential', addr: 'Ozhuginasery, Nagercoil', req: '2BHK ground floor, around 1,200 sq ft', budget: 2200000, status: 'Quotation Sent', follow: 2, notes: 'Quotation revised once - he asked for a lower rate. Call on the follow-up date.' },
  { id: 'lead_nego', name: 'Selvakumar Hollow Blocks', phone: '04652 260 871', source: 'Walk-in', workType: 'Factory shed', cat: 'commercial', addr: 'Thovalai', req: 'Pre-engineered shed 60 x 120 ft', budget: 4800000, status: 'Quotation Sent', follow: 1, notes: 'Comparing with a Tirunelveli contractor. Our rate is 4% higher.' },
  { id: 'lead_kavitha', name: 'Kavitha Selvaraj', phone: '90039 67124', source: 'Referral', workType: 'New house construction', cat: 'residential', addr: 'Suchindram', req: 'G+1 residence, 2,250 sq ft', budget: 4500000, status: 'Converted', follow: null, notes: 'Converted - agreement sent, booking advance received.' },
  { id: 'lead_ramesh', name: 'Ramesh & Latha', phone: '94421 66710', source: 'Website', workType: 'New house construction', cat: 'residential', addr: 'Vadasery Extension', req: '3BHK G+1, 1,850 sq ft', budget: 3800000, status: 'Converted', follow: null, notes: 'Converted - site running.' },
  { id: 'lead_hold', name: 'Arul Prakash', phone: '96269 13307', source: 'Website', workType: 'Duplex villa', cat: 'residential', addr: 'Kanyakumari', req: 'Duplex villa on a 10 cent plot', budget: 6500000, status: 'Contacted', follow: 25, notes: 'Waiting for his bank loan sanction.' },
];

// --- shop bills -------------------------------------------------------------------

interface Line { d: string; q: number; u: string; r: number }
interface BillSeed { id: string; ven: string; proj: string; desc: string; lines: Line[]; d: number; due?: number | null; pays?: { amt: number | 'all'; d: number; batch: string; mode: string; ref?: string }[]; oneAmount?: number }

// --- products (Products page; every bill line is tied to one, so a site's
// Materials tab can say bought / moved / used / left - UPGRADES 13) ---------------

const products: Rec[] = [
  { id: 'prod_opc', name: 'OPC 53 grade cement', unit: 'bags', category: 'Cement' },
  { id: 'prod_ppc', name: 'PPC cement', unit: 'bags', category: 'Cement' },
  { id: 'prod_tmt8', name: 'TMT Fe550 8mm', unit: 'tonne', category: 'Steel' },
  { id: 'prod_tmt10', name: 'TMT Fe550 10mm', unit: 'tonne', category: 'Steel' },
  { id: 'prod_tmt12', name: 'TMT Fe550 12mm', unit: 'tonne', category: 'Steel' },
  { id: 'prod_tmt16', name: 'TMT Fe550 16mm', unit: 'tonne', category: 'Steel' },
  { id: 'prod_wire', name: 'Binding wire', unit: 'kg', category: 'Steel' },
  { id: 'prod_msand', name: 'M-sand', unit: 'units', category: 'Sand & jelly' },
  { id: 'prod_psand', name: 'P-sand (plastering)', unit: 'units', category: 'Sand & jelly' },
  { id: 'prod_jelly', name: '20mm jelly', unit: 'units', category: 'Sand & jelly' },
  { id: 'prod_nails', name: 'Nails (assorted)', unit: 'kg', category: 'Hardware' },
  { id: 'prod_cover', name: 'Cover blocks', unit: 'nos', category: 'Hardware' },
  { id: 'prod_cp', name: 'CP fittings set', unit: 'sets', category: 'Plumbing' },
  { id: 'prod_pvc', name: 'PVC pipes & bends', unit: 'lot', category: 'Plumbing' },
  { id: 'prod_db', name: 'DB board 8-way', unit: 'nos', category: 'Electrical' },
  { id: 'prod_mcb', name: 'MCB (assorted)', unit: 'nos', category: 'Electrical' },
  { id: 'prod_wire25', name: 'FR wire 2.5 sq mm', unit: 'coils', category: 'Electrical' },
  { id: 'prod_walltile', name: 'Wall tiles 300x450', unit: 'sq ft', category: 'Tiles' },
  { id: 'prod_floortile', name: 'Anti-skid floor tiles', unit: 'sq ft', category: 'Tiles' },
  { id: 'prod_vitrified', name: 'Vitrified tiles 600x600', unit: 'sq ft', category: 'Tiles' },
  { id: 'prod_ewc', name: 'EWC with seat cover', unit: 'nos', category: 'Sanitary' },
  { id: 'prod_basin', name: 'Wash basin with pedestal', unit: 'nos', category: 'Sanitary' },
  { id: 'prod_doorframe', name: 'Teak door frame', unit: 'nos', category: 'Wood' },
];
const productIdOf = (name: string) => products.find((p) => p.name === name)?.id;

const bills: BillSeed[] = [
  // One handover of cash to Amman covering two bills - shows the batch on screen.
  { id: 'bill_amman1', ven: 'ven_amman', proj: 'proj_site1', desc: 'OPC 53 cement — 200 bags', lines: [{ d: 'OPC 53 grade cement', q: 200, u: 'bags', r: 420 }], d: -46, pays: [{ amt: 'all', d: -33, batch: 'batch_amman_a', mode: 'bank transfer', ref: 'NEFT 4471' }] },
  { id: 'bill_amman2', ven: 'ven_amman', proj: 'proj_site3', desc: 'OPC 53 cement — 150 bags', lines: [{ d: 'OPC 53 grade cement', q: 150, u: 'bags', r: 420 }], d: -40, pays: [{ amt: 'all', d: -33, batch: 'batch_amman_a', mode: 'bank transfer', ref: 'NEFT 4471' }] },
  { id: 'bill_amman3', ven: 'ven_amman', proj: 'proj_site2', desc: 'OPC 53 cement — 180 bags, slab', lines: [{ d: 'OPC 53 grade cement', q: 180, u: 'bags', r: 425 }], d: -20, pays: [{ amt: 40000, d: -6, batch: 'batch_amman_b', mode: 'UPI', ref: 'UPI 30918' }] },
  { id: 'bill_amman4', ven: 'ven_amman', proj: 'proj_site1', desc: 'PPC cement — 120 bags, plastering', lines: [{ d: 'PPC cement', q: 120, u: 'bags', r: 395 }], d: -12 },
  // Ganapathy Steels: four open bills, the oldest due this week - the "pay a shop one
  // amount, oldest bills first" moment.
  { id: 'bill_steel1', ven: 'ven_ganapathy', proj: 'proj_site1', desc: 'TMT 12mm — 1.8 tonne', lines: [{ d: 'TMT Fe550 12mm', q: 1.8, u: 'tonne', r: 68000 }], d: -56 },
  { id: 'bill_steel2', ven: 'ven_ganapathy', proj: 'proj_site2', desc: 'TMT 10/12/16mm — 2.4 tonne', lines: [{ d: 'TMT Fe550 10mm', q: 0.8, u: 'tonne', r: 68500 }, { d: 'TMT Fe550 12mm', q: 1.0, u: 'tonne', r: 68000 }, { d: 'TMT Fe550 16mm', q: 0.6, u: 'tonne', r: 67500 }], d: -38 },
  { id: 'bill_steel3', ven: 'ven_ganapathy', proj: 'proj_site3', desc: 'TMT 8mm + binding wire', lines: [{ d: 'TMT Fe550 8mm', q: 0.6, u: 'tonne', r: 69000 }, { d: 'Binding wire', q: 50, u: 'kg', r: 86 }], d: -21 },
  { id: 'bill_steel4', ven: 'ven_ganapathy', proj: 'proj_site2', desc: 'TMT 16mm — 1.2 tonne, first floor', lines: [{ d: 'TMT Fe550 16mm', q: 1.2, u: 'tonne', r: 67500 }], d: -9 },
  { id: 'bill_kanya1', ven: 'ven_kanya', proj: 'proj_site2', desc: 'M-sand 3 units + 20mm jelly 2 units', lines: [{ d: 'M-sand', q: 3, u: 'units', r: 5200 }, { d: '20mm jelly', q: 2, u: 'units', r: 4600 }], d: -30, pays: [{ amt: 15000, d: -2, batch: 'batch_kanya_a', mode: 'cash' }] },
  { id: 'bill_kanya2', ven: 'ven_kanya', proj: 'proj_site1', desc: 'M-sand 4 units, plastering', lines: [{ d: 'P-sand (plastering)', q: 4, u: 'units', r: 5600 }], d: -15 },
  { id: 'bill_sri1', ven: 'ven_sri', proj: 'proj_site4', desc: 'CP fittings and PVC pipes', lines: [{ d: 'CP fittings set', q: 2, u: 'sets', r: 9800 }, { d: 'PVC pipes & bends', q: 1, u: 'lot', r: 7450 }], d: -25, pays: [{ amt: 'all', d: -20, batch: 'batch_sri_a', mode: 'UPI', ref: 'UPI 22870' }] },
  { id: 'bill_sri2', ven: 'ven_sri', proj: 'proj_site1', desc: 'Binding wire, nails, cover blocks', lines: [{ d: 'Binding wire', q: 40, u: 'kg', r: 88 }, { d: 'Nails (assorted)', q: 25, u: 'kg', r: 110 }, { d: 'Cover blocks', q: 600, u: 'nos', r: 6 }], d: -4 },
  { id: 'bill_deepa1', ven: 'ven_deepa', proj: 'proj_site3', desc: 'DB boards, MCBs and wires', lines: [{ d: 'DB board 8-way', q: 3, u: 'nos', r: 4200 }, { d: 'MCB (assorted)', q: 30, u: 'nos', r: 380 }, { d: 'FR wire 2.5 sq mm', q: 12, u: 'coils', r: 2350 }], d: -18, pays: [{ amt: 25000, d: -10, batch: 'batch_deepa_a', mode: 'cash' }] },
  { id: 'bill_royal1', ven: 'ven_royal', proj: 'proj_site4', desc: 'Wall + floor tiles', lines: [{ d: 'Wall tiles 300x450', q: 420, u: 'sq ft', r: 62 }, { d: 'Anti-skid floor tiles', q: 180, u: 'sq ft', r: 74 }], d: -28, pays: [{ amt: 'all', d: -21, batch: 'batch_royal_a', mode: 'cheque', ref: 'Chq 004517' }] },
  { id: 'bill_royal2', ven: 'ven_royal', proj: 'proj_site4', desc: 'Sanitary ware — 2 bathrooms', lines: [{ d: 'EWC with seat cover', q: 2, u: 'nos', r: 8400 }, { d: 'Wash basin with pedestal', q: 2, u: 'nos', r: 3900 }], d: -6 },
  { id: 'bill_timber1', ven: 'ven_timber', proj: 'proj_site1', desc: 'Teak door frames — 6 nos', lines: [{ d: 'Teak door frame', q: 6, u: 'nos', r: 6800 }], d: -3, due: null },
  // An OLD bill saved as one amount (before purchases were itemised): the site's
  // Materials tab lists it under "Add the items" (UPGRADES 13, old data).
  { id: 'bill_sri_old', ven: 'ven_sri', proj: 'proj_site3', desc: 'Hardware items — one bill (not itemised)', lines: [], oneAmount: 14600, d: -44, pays: [{ amt: 'all', d: -40, batch: 'batch_sri_old', mode: 'cash' }] },
  // The handed-over villa's floor tiles - 120 sq ft were still lying there at the
  // end of the job, 40 of them moved to the company store: "Not used at the end of
  // this job" (UPGRADES 13).
  { id: 'bill_royal_villa', ven: 'ven_royal', proj: 'proj_site5', desc: 'Vitrified flooring — whole villa', lines: [{ d: 'Vitrified tiles 600x600', q: 1900, u: 'sq ft', r: 68 }], d: -200, pays: [{ amt: 'all', d: -185, batch: 'batch_royal_villa', mode: 'bank transfer', ref: 'NEFT 12655' }] },
];

/** Cement sent back to the shop off a bill: the bill's amount comes down (UPGRADES 13). */
const RETURNS = [
  { id: 'ret_amman3', bill: 'bill_amman3', product: 'prod_opc', qty: 10, d: -14, reason: '10 bags left over after the slab - sent back to the shop' },
];

// --- customer payments (with the receipts the app would have printed) -------------

interface PaySeed {
  proj: string; amt: number; d: number; mode: string; ref?: string; alloc?: { amt: number; purpose: string; stage?: number; desc?: string }[]; notes?: string;
  /** Edited after it was entered (UPGRADES 17): what it first said. */
  edited?: { amt: number; d: number };
  /** Deleted (UPGRADES 17): kept on record, counts nowhere, receipt cancelled. */
  deleted?: { reason: string; d: number };
  /** The customer bill it was paid against (CUSTOMER_BILLS). */
  bill?: string;
}

const customerPayments: PaySeed[] = [
  // Ramesh - G+1 residence (six payments, so the site's Money tab shows its latest
  // five and "View full list" - UPGRADES 15)
  { proj: 'proj_site1', amt: 375000, d: -98, mode: 'bank transfer', ref: 'NEFT 88213', alloc: [{ amt: 375000, purpose: 'advance', desc: 'Booking advance (10%)' }] },
  { proj: 'proj_site1', amt: 750000, d: -70, mode: 'bank transfer', ref: 'NEFT 90477', alloc: [{ amt: 750000, purpose: 'milestone', stage: 1, desc: 'Foundation complete' }], bill: 'cbill_ramesh_plinth' },
  { proj: 'proj_site1', amt: 200000, d: -55, mode: 'cheque', ref: 'Chq 118150', notes: 'Plinth beam - part payment.' },
  { proj: 'proj_site1', amt: 750000, d: -38, mode: 'cheque', ref: 'Chq 118204', alloc: [{ amt: 650000, purpose: 'milestone', stage: 2, desc: 'Ground floor roof slab' }, { amt: 100000, purpose: 'variation', desc: 'Portico and sit-out (agreed extra)' }] },
  { proj: 'proj_site1', amt: 150000, d: -19, mode: 'UPI', ref: 'UPI 60214', notes: 'Brickwork - first floor.' },
  { proj: 'proj_site1', amt: 350000, d: -5, mode: 'UPI', ref: 'UPI 61540', alloc: [{ amt: 350000, purpose: 'milestone', stage: 2, desc: 'First floor roof slab' }], bill: 'cbill_ramesh_slab' },
  // Dr. Jose - clinic. The last one was typed in as ₹6,50,000 and corrected the next
  // day to ₹6,00,000 - the receipt keeps its number and prints the corrected amount.
  { proj: 'proj_site2', amt: 620000, d: -58, mode: 'cheque', ref: 'Chq 551902', alloc: [{ amt: 620000, purpose: 'advance', desc: 'Advance (10%)' }] },
  { proj: 'proj_site2', amt: 1240000, d: -26, mode: 'bank transfer', ref: 'RTGS 20914', alloc: [{ amt: 1240000, purpose: 'milestone', stage: 1, desc: 'Foundation and plinth' }] },
  { proj: 'proj_site2', amt: 600000, d: -9, mode: 'UPI', ref: 'UPI 77802', edited: { amt: 650000, d: -8 } },
  // Sunrise - godown. One cheque was entered twice; the second copy was deleted.
  { proj: 'proj_site3', amt: 450000, d: -140, mode: 'bank transfer', ref: 'NEFT 30012', alloc: [{ amt: 450000, purpose: 'advance', desc: 'Advance on signing' }] },
  { proj: 'proj_site3', amt: 800000, d: -100, mode: 'bank transfer', ref: 'NEFT 31876', alloc: [{ amt: 800000, purpose: 'milestone', stage: 1, desc: 'Foundation and plinth complete' }] },
  { proj: 'proj_site3', amt: 700000, d: -60, mode: 'bank transfer', ref: 'NEFT 34410', alloc: [{ amt: 700000, purpose: 'milestone', stage: 2 }], bill: 'cbill_sunrise_shed' },
  { proj: 'proj_site3', amt: 400000, d: -17, mode: 'cheque', ref: 'Chq 220981', alloc: [{ amt: 400000, purpose: 'milestone', stage: 3, desc: 'Walls and plastering' }] },
  { proj: 'proj_site3', amt: 400000, d: -17, mode: 'cheque', ref: 'Chq 220981', deleted: { reason: 'Entered twice by mistake - same cheque', d: -16 } },
  // Beena - renovation (delayed)
  { proj: 'proj_site4', amt: 250000, d: -72, mode: 'cash' },
  { proj: 'proj_site4', amt: 200000, d: -35, mode: 'UPI', ref: 'UPI 49017', notes: 'Kitchen stage. Balance on handover.', alloc: [{ amt: 200000, purpose: 'general' }], bill: 'cbill_beena_kitchen' },
  // Priya & Arun - handed over, fully paid
  { proj: 'proj_site5', amt: 320000, d: -470, mode: 'bank transfer', ref: 'NEFT 10021' },
  { proj: 'proj_site5', amt: 960000, d: -380, mode: 'bank transfer', ref: 'NEFT 12298' },
  { proj: 'proj_site5', amt: 960000, d: -260, mode: 'bank transfer', ref: 'NEFT 14765' },
  { proj: 'proj_site5', amt: 640000, d: -160, mode: 'bank transfer', ref: 'NEFT 16520' },
  { proj: 'proj_site5', amt: 320000, d: -110, mode: 'cheque', ref: 'Chq 330147', notes: 'Final payment at handover.' },
  // St. Mary's - handed over, retention still held
  { proj: 'proj_site6', amt: 1080000, d: -540, mode: 'cheque', ref: 'Chq 700125' },
  { proj: 'proj_site6', amt: 1620000, d: -430, mode: 'cheque', ref: 'Chq 700411' },
  { proj: 'proj_site6', amt: 1620000, d: -330, mode: 'cheque', ref: 'Chq 700692' },
  { proj: 'proj_site6', amt: 680000, d: -250, mode: 'cheque', ref: 'Chq 700905', notes: 'Rs. 4,00,000 retention held for 12 months as per agreement.' },
  // Kavitha - booking advance
  { proj: 'proj_site7', amt: 200000, d: -6, mode: 'UPI', ref: 'UPI 90341', alloc: [{ amt: 200000, purpose: 'advance', desc: 'Booking advance' }] },
];

// --- bills to customers (24 Dec 2026, BILLING-PLAN.md) ----------------------------
// One of each state: paid, part paid, just raised (with GST on top), changed (version 2)
// and cancelled. The money on them is the payments above that name them - no extra income.
// Ramesh's "Extra work" quotation is left un-billed on purpose: "Make bill" to show live.
// So is Sunrise Godown's finished Electrical & Plumbing stage (₹2,95,000): the one flow
// finished stage -> bill from its quotation -> send, for the intro video (27 Dec 2026).

type BillLineSeed = { d: string; q: number; u?: string; r: number };
interface CustomerBillSeed {
  id: string; proj: string; d: number; title: string; gst?: CustomerBillGst;
  /** From a stage of the agreement's payment schedule. */
  stage?: { agreement: string; line: string; stage?: number };
  versions: { d: number; lines: BillLineSeed[]; reason?: string; notes?: string }[];
  cancelled?: { d: number; reason: string };
}
const stageLines = (description: string, percentage: number, contract: number): BillLineSeed[] =>
  linesFromStage({ description, percentage, amount: Math.round((contract * percentage) / 100) }, contract).lines
    .map((l) => ({ d: l.description, q: l.quantity, r: l.rate }));

const CUSTOMER_BILLS: CustomerBillSeed[] = [
  { id: 'cbill_ramesh_plinth', proj: 'proj_site1', d: -74, title: 'Foundation and plinth complete', stage: { agreement: 'agr_ramesh', line: 'proj_site1_ms2', stage: 1 },
    versions: [{ d: -74, lines: stageLines('Foundation and plinth complete', 20, 3750000) }] },
  { id: 'cbill_sunrise_shed', proj: 'proj_site3', d: -64, title: 'Steel columns and roof trusses', stage: { agreement: 'agr_sunrise', line: 'proj_site3_ms3', stage: 2 },
    versions: [{ d: -64, lines: [{ d: 'Steel columns and roof trusses, erected', q: 1, r: 700000 }] }] },
  { id: 'cbill_sunrise_twice', proj: 'proj_site3', d: -63, title: 'Steel columns and roof trusses', stage: { agreement: 'agr_sunrise', line: 'proj_site3_ms3', stage: 2 },
    versions: [{ d: -63, lines: [{ d: 'Steel columns and roof trusses, erected', q: 1, r: 700000 }] }],
    cancelled: { d: -62, reason: 'Made twice by mistake' } },
  { id: 'cbill_beena_kitchen', proj: 'proj_site4', d: -37, title: 'On completion of kitchen', stage: { agreement: 'agr_beena', line: 'agr_beena_ff_ps2' },
    versions: [
      { d: -37, lines: stageLines('On completion of kitchen', 40, 890000) },
      { d: -21, lines: [...stageLines('On completion of kitchen', 40, 890000), { d: 'Loft shelves above the kitchen (extra)', q: 40, u: 'sq.ft', r: 350 }], reason: 'Customer asked for loft shelves to be added' },
    ] },
  { id: 'cbill_ramesh_slab', proj: 'proj_site1', d: -7, title: 'First floor roof slab', stage: { agreement: 'agr_ramesh', line: 'proj_site1_ms4', stage: 2 },
    versions: [{ d: -7, lines: stageLines('First floor roof slab', 20, 3750000), notes: 'Please pay within 7 days of this bill.' }] },
  { id: 'cbill_jose_slab', proj: 'proj_site2', d: -3, title: 'Ground floor roof slab', stage: { agreement: 'agr_jose', line: 'proj_site2_ms3', stage: 2 },
    versions: [{ d: -3, lines: stageLines('Ground floor roof slab', 20, 6200000), notes: 'Please pay within 7 days of this bill.' }] },
  { id: 'cbill_kavitha_site', proj: 'proj_site7', d: -1, title: 'Soil test, drawings and site clearing', gst: 'onTop',
    versions: [{ d: -1, lines: [
      { d: 'Soil test', q: 3, u: 'nos', r: 4500 },
      { d: 'Structural drawings', q: 1, r: 35000 },
      { d: 'Clearing and levelling the plot', q: 2250, u: 'sq.ft', r: 8 },
    ] }] },
];

/** Number and words of each bill, in the order they were made - the payments print them. */
const billFacts: Record<string, { number: string; title: string }> = {};
const billCounters: Record<string, number> = {};
[...CUSTOMER_BILLS].sort((a, b) => a.d - b.d).forEach((b) => {
  const series = billSeries(b.gst || 'none');
  const fy = financialYear(at(b.d, 12));
  const key = `${series}-${fy}`;
  billCounters[key] = (billCounters[key] || 0) + 1;
  billFacts[b.id] = { number: billNumber('TB', series, fy, billCounters[key]), title: b.title };
});

function seedCustomerBills(): void {
  store.set('settings', 'customerBillCounter', { ...billCounters });
  CUSTOMER_BILLS.forEach((b) => {
    const proj = projects.find((p) => p.id === b.proj)!;
    const cust = customers.find((c) => c.id === proj.customerId)!;
    const gstMode = b.gst || 'none';
    b.versions.forEach((v, i) => {
      const lines = v.lines.map((l, k) => ({ id: `${b.id}_l${k + 1}`, description: l.d, quantity: l.q, unit: l.u || '', rate: l.r, amount: lineAmount(l.q, l.r) }));
      const totals = billTotals(lines, gstMode, 18);
      const made = at(v.d, 11);
      store.set(`customerBills/${b.id}/versions`, String(i + 1), {
        version: i + 1, title: b.title, date: at(b.d, 12), lines, gstMode, gstRate: gstMode === 'none' ? 0 : 18, ...totals,
        notes: v.notes || '', reason: v.reason,
        customer: { name: cust.name, phone: cust.phone, address: cust.billingAddress },
        site: { title: proj.title, address: proj.siteAddress || '' }, company: { ...COMPANY },
        createdAt: made, createdBy: OWNER_UID, createdByName: OWNER_NAME,
      });
      if (i < b.versions.length - 1) return;
      const paid = customerPayments.filter((p) => p.bill === b.id);
      store.set('customerBills', b.id, {
        number: billFacts[b.id].number, series: billSeries(gstMode), customerId: cust.id, projectId: proj.id,
        source: b.stage
          ? { kind: 'stage', agreementId: b.stage.agreement, scheduleLineId: b.stage.line, stageId: b.stage.stage ? `${b.proj}_stage_${b.stage.stage}` : undefined }
          : { kind: 'blank' },
        currentVersion: i + 1, title: b.title, date: at(b.d, 12), gstMode, total: totals.total,
        ...(b.cancelled ? { cancelled: true, cancelReason: b.cancelled.reason, cancelledAt: at(b.cancelled.d, 10), cancelledByName: OWNER_NAME } : {}),
        ...(paid.length ? { lastPaymentAt: at(Math.max(...paid.map((p) => p.d)), 12) } : {}),
        createdAt: at(b.d, 11), createdBy: OWNER_UID, createdByName: OWNER_NAME, updatedAt: made,
      });
    });
  });
}

// --- seeding ----------------------------------------------------------------------

export function seedDemoData(): void {
  store.reset();
  const projById = (id: string) => projects.find((p) => p.id === id)!;
  const custOf = (projId: string) => customers.find((c) => c.id === projById(projId).customerId)!;
  let expN = 0;
  const addExpense = (e: Rec) => {
    const id = e.id ?? `exp_${(++expN).toString().padStart(3, '0')}`;
    store.set('expenses', id, { createdAt: e.date, updatedAt: e.date, ...ACTOR, ...e, id });
    return id;
  };

  // Company profile + number counters --------------------------------------------
  store.set('settings', 'companyProfile', { ...COMPANY });

  // The team: the owner, the office, and the site supervisor (linked to his
  // Workforce record, which is what his own phone view keys off).
  store.set('users', OWNER_UID, { email: OWNER_EMAIL, name: OWNER_NAME, role: 'owner', createdAt: days(-900) });
  store.set('users', 'demo_office_uid', { email: DEMO_LOGINS.office, name: 'Priya S', role: 'office_staff', createdAt: days(-600) });
  store.set('users', 'demo_supervisor_uid', { email: DEMO_LOGINS.supervisor, name: 'Murugan P', role: 'supervisor', linkedWorkforceId: W.murugan, createdAt: days(-300) });
  store.set('supervisorInvites', DEMO_LOGINS.supervisor, {
    email: DEMO_LOGINS.supervisor, workforceId: W.murugan, workforceName: 'Murugan P', invitedBy: OWNER_UID, invitedAt: days(-301), usedAt: days(-300),
  });

  customers.forEach((c) => {
    const { since, ...rest } = c;
    store.set('customers', c.id, { ...rest, createdAt: at(since, 10), updatedAt: at(Math.min(since + 5, -1), 16) });
  });

  categories.forEach((c) => store.set('workforceCategories', c.id, { name: c.name, isActive: true, createdAt: days(-400), updatedAt: days(-400) }));
  products.forEach((p) => store.set('products', p.id, { ...p, isActive: true, createdAt: days(-400), createdBy: OWNER_UID, createdByName: OWNER_NAME, updatedAt: days(-400) }));

  vendors.forEach((v) =>
    store.set('vendors', v.id, { ...v, isActive: true, createdAt: days(-400), updatedAt: days(-60), ...ACTOR }),
  );

  workforce.forEach((w) => {
    const { joined, ...rest } = w;
    store.set('workforce', w.id, { ...rest, isActive: true, address: 'Nagercoil', joinedOn: day(joined), createdAt: day(joined), updatedAt: days(-20) });
  });

  // Projects, stages and schedules ---------------------------------------------------
  projects.forEach((p) => {
    // The schedule first: its activities decide every stage's dates and
    // progress below, so the project list, the project page, the Stages tab and
    // the Gantt all show the SAME percentage (they used to disagree: 59% vs 51%).
    if (p.schedule) seedProjectSchedule({ id: p.id, start: p.start, due: p.due, ...p.schedule });
    const acts = store.all(`projects/${p.id}/schedule`);
    // The agreed handover IS the plan's last day (whole working days, so it can land a day off p.due).
    const due = acts.length ? Math.max(...acts.map((a) => a.baselineFinish as number)) : p.due;
    const span = Math.round((p.due - p.start) / STAGE_NAMES.length);
    let firstOpen = -1;
    const stages = STAGE_NAMES.map((name, i) => {
      const id = `${p.id}_stage_${i + 1}`;
      const mine = acts.filter((a) => a.stageId === id);
      const weight = mine.reduce((s, a) => s + Math.max(1, a.durationDays), 0);
      const pct = p.status === 'Completed' ? 100
        : weight ? Math.round(mine.reduce((s, a) => s + Math.max(1, a.durationDays) * (a.percentComplete || 0), 0) / weight) : 0;
      const status = pct >= 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Pending';
      if (status !== 'Completed' && firstOpen < 0) firstOpen = i;
      const starts = mine.map((a) => a.baselineStart).filter((x): x is number => typeof x === 'number');
      const ends = mine.map((a) => a.baselineFinish).filter((x): x is number => typeof x === 'number');
      return {
        id, name, order: i + 1,
        startDate: starts.length ? Math.min(...starts) : p.start + span * i,
        endDate: ends.length ? Math.max(...ends) : p.start + span * (i + 1),
        status, progressPercentage: pct, tasks: [],
        notes: status === 'Completed' ? 'Checked and signed off by the site engineer.' : '',
        workLogs: [] as Rec[],
      };
    });
    // A short site diary on the stage being worked on now.
    if (firstOpen >= 0 && stages[firstOpen].status === 'In Progress') {
      stages[firstOpen].workLogs = [
        { id: `${p.id}_log1`, text: 'Work going as planned. Material on site for the week.', date: at(-6, 18), createdBy: OWNER_UID, createdAt: at(-6, 18) },
        { id: `${p.id}_log2`, text: 'Customer visited the site and was happy with the progress.', date: at(-2, 17), createdBy: OWNER_UID, createdAt: at(-2, 17) },
      ];
    }
    const progress = Math.round(stages.reduce((s, st) => s + st.progressPercentage, 0) / stages.length);

    const completedFields = p.completed
      ? {
          actualCompletion: p.completed,
          warrantyEnabled: true,
          warranty: {
            title: '1-year structural & leakage warranty',
            description: 'Covers seepage, plaster cracks and plumbing leaks arising from workmanship.',
            startDate: p.completed,
            expiryDate: p.completed + 365 * DAY,
            terms: 'Report within 7 days of noticing. Attended within 72 hours.',
            exclusions: 'Damage from alterations by others, natural calamities, normal wear.',
          },
        }
      : { warrantyEnabled: false };

    store.set('projects', p.id, {
      customerId: p.customerId, title: p.title, type: p.type,
      siteAddress: p.siteAddress, scopeSummary: p.scope,
      startDate: p.start, expectedCompletion: due,
      agreedValue: p.agreedValue, allocatedAmount: p.allocated,
      agreedValueHistory: p.history?.map((h) => ({ amount: h.amount, reason: h.reason, date: at(h.d, 12), changedBy: OWNER_UID, changedByName: OWNER_NAME })),
      status: p.status, progressPercentage: progress,
      stages, assignedWorkforceIds: p.crew,
      ...completedFields,
      createdAt: p.opened === undefined ? p.start - 10 * DAY : at(p.opened, 10), updatedAt: days(-1), createdBy: OWNER_UID,
    });

    // The Stages screen reads the projects/{id}/stages SUBCOLLECTION, not the
    // array on the project document. Write both.
    stages.forEach((st) => store.set(`projects/${p.id}/stages`, st.id, st));
  });

  // Plans & ideas (shown on the project's Plans tab) ----------------------------------
  const ideas: Rec[] = [
    { proj: 'proj_site1', title: 'Ground floor plan — final', cat: 'Floor Plan', img: '/demo-media/floor-plan-ground.svg', status: 'Approved', d: -104, desc: 'Approved by Ramesh & Latha before the agreement.' },
    { proj: 'proj_site1', title: 'Front elevation', cat: 'Elevation', img: '/demo-media/elevation-front.svg', status: 'Approved', d: -101, desc: 'Cream and terracotta, as chosen by the customer.' },
    { proj: 'proj_site1', title: 'Modular kitchen reference', cat: 'Interior', img: '/demo-media/kitchen-idea.svg', status: 'Pending', d: -3, desc: 'Latha shared this on WhatsApp. Quote for it before finishing starts.' },
    { proj: 'proj_site2', title: 'Clinic front — concept', cat: 'Exterior', img: '/demo-media/clinic-elevation.svg', status: 'Approved', d: -62, desc: 'Glass front for the waiting area.' },
    { proj: 'proj_site2', title: 'Parking shed option', cat: 'Other', status: 'Rejected', d: -20, desc: 'Doctor dropped the covered parking to save cost.' },
    { proj: 'proj_site7', title: 'Ground floor plan — draft 2', cat: 'Floor Plan', img: '/demo-media/floor-plan-ground.svg', status: 'Pending', d: -8, desc: 'Kitchen moved to the north-east corner as asked.' },
  ];
  ideas.forEach((i, n) =>
    store.set(`projects/${i.proj}/ideas`, `idea_${n + 1}`, {
      projectId: i.proj, title: i.title, description: i.desc, imageUrl: i.img, category: i.cat, status: i.status,
      createdBy: OWNER_UID, createdAt: at(i.d, 15),
    }),
  );

  // Case studies - the two handed-over projects, published -----------------------------
  store.set('publicProjects', 'priya-arun-villa-asaripallam', {
    internalProjectId: 'proj_site5', title: 'A 2,100 sq ft family villa in Asaripallam', category: 'Residential',
    description: 'Ground + 1 villa for a young family, built in 11 months and handed over a week early. Teak doors, vitrified flooring, rainwater harvesting and a terrace garden.',
    featuredImage: '/demo-media/house-handover.svg', gallery: ['/demo-media/floor-plan-ground.svg', '/demo-media/elevation-front.svg'],
    keyHighlights: { duration: '11 months', area: '2,100 sq ft', location: 'Asaripallam, Nagercoil', client: 'Priya & Arun Raj' },
    isPublished: true, publishedAt: days(-100), publishedBy: OWNER_UID, updatedAt: days(-100),
  });
  store.set('publicProjects', 'st-marys-classroom-block-eraniel', {
    internalProjectId: 'proj_site6', title: 'Six-classroom block for a matric school', category: 'Commercial',
    description: 'A single-storey classroom block with staff room and toilets, built during the school year without stopping classes. Finished on schedule for the new academic year.',
    featuredImage: '/demo-media/school-block.svg', gallery: ['/demo-media/elevation-front.svg'],
    keyHighlights: { duration: '9 months', area: '4,600 sq ft', location: 'Eraniel', client: "St. Mary's Matric School" },
    isPublished: true, publishedAt: days(-240), publishedBy: OWNER_UID, updatedAt: days(-240),
  });

  // Customer payments + receipts (numbered in date order). Since UPGRADES 17 a receipt
  // never prints the contract value or a balance: it lists the earlier payments on
  // the same site, which utils/receiptDocument.ts reads when the PDF is built.
  [...customerPayments].sort((a, b) => a.d - b.d).forEach((raw, i) => {
    // Paid against a bill: the receipt names the bill, as the app writes it.
    const p: PaySeed = raw.bill ? { ...raw, alloc: raw.alloc?.map((a) => ({ ...a, desc: againstBill(billFacts[raw.bill!]) })) } : raw;
    const id = `pay_${(i + 1).toString().padStart(3, '0')}`;
    const receiptId = `rcpt_${(i + 1).toString().padStart(3, '0')}`;
    const receiptNumber = `TB/R/${yearOf(at(p.d, 12))}/${pad4(i + 1)}`;
    const proj = projById(p.proj);
    const cust = custOf(p.proj);
    const allocations = p.alloc?.map((a, k) => ({
      id: `${id}_a${k + 1}`, amount: a.amt, purpose: a.purpose, description: a.desc,
      stageId: a.stage ? `${p.proj}_stage_${a.stage}` : undefined,
    }));
    const date = at(p.d, 12);
    const deleted = p.deleted
      ? { voided: true, amount: 0, originalAmount: p.amt, voidReason: p.deleted.reason, voidedAt: at(p.deleted.d, 10), voidedBy: OWNER_UID, voidedByName: OWNER_NAME }
      : {};
    const edited = p.edited
      ? {
          editedAt: at(p.edited.d, 10), editedBy: OWNER_UID, editedByName: OWNER_NAME,
          editHistory: [{ at: at(p.edited.d, 10), by: OWNER_UID, byName: OWNER_NAME, before: { amount: p.edited.amt, date, paymentMode: p.mode } }],
        }
      : {};
    store.set('payments', id, {
      customerId: cust.id, quotationId: '', projectId: p.proj,
      amount: p.amt, date, paymentMode: p.mode, referenceNumber: p.ref, notes: p.notes,
      // The Stage column on the project's Finances tab reads this.
      stageId: p.alloc?.find((x) => x.stage)?.stage ? `${p.proj}_stage_${p.alloc.find((x) => x.stage)!.stage}` : undefined,
      allocations, receivedBy: OWNER_UID, receiptGenerated: true, receiptId, receiptNumber,
      customerBillId: p.bill, customerBillNumber: p.bill ? billFacts[p.bill].number : undefined,
      createdAt: date, createdBy: OWNER_UID,
      ...edited, ...deleted,
    });
    store.set('receipts', receiptId, {
      receiptNumber, paymentId: id, quotationId: '',
      snapshot: {
        clientName: cust.name, projectName: proj.title, amountReceived: p.amt, paymentMode: p.mode, date,
        allocations: p.alloc?.map((a) => ({
          amount: a.amt, purpose: a.purpose, description: a.desc,
          stageName: a.stage ? STAGE_NAMES[a.stage - 1] : undefined,
        })),
        companySettings: { ...COMPANY },
      },
      isVoided: !!p.deleted, voidReason: p.deleted?.reason, createdAt: date, createdBy: OWNER_UID,
    });
  });
  store.set('settings', 'receiptCounter', { current: customerPayments.length });
  seedCustomerBills();

  // Shop bills, and the Expense every payment against them writes -------------------
  bills.forEach((b) => {
    const vendor = vendors.find((v) => v.id === b.ven)!;
    const lineItems = b.lines.map((l, k) => ({ id: `${b.id}_l${k + 1}`, productId: productIdOf(l.d), description: l.d, quantity: l.q, unit: l.u, rate: l.r, amount: Math.round(l.q * l.r) }));
    // A return to the shop lowers the bill's amount (the item lines stay as bought).
    const returned = RETURNS.filter((r) => r.bill === b.id).reduce((s, r) => {
      const line = lineItems.find((l) => l.productId === r.product)!;
      return s + Math.round(r.qty * line.rate);
    }, 0);
    const amount = (b.oneAmount ?? lineItems.reduce((s, l) => s + l.amount, 0)) - returned;
    const credit = vendor.defaultCreditDays ?? 15;
    const dueDate = b.due === null || credit === 0 ? undefined : day(b.d + credit);
    let paid = 0;
    const payments = (b.pays ?? []).map((p, k) => {
      const amt = p.amt === 'all' ? amount - paid : p.amt;
      paid += amt;
      const date = at(p.d, 15);
      addExpense({
        category: 'Purchases / Bills', description: `Paid ${vendor.name} - ${b.desc}`, amount: amt, date,
        payeeType: 'vendor', payeeId: vendor.id, payeeName: vendor.name,
        paidBy: p.mode === 'cash' ? 'Company cash' : p.mode === 'UPI' ? 'Company UPI' : 'Company bank',
        paymentMethod: p.mode, referenceNumber: p.ref, billId: b.id, paymentBatchId: p.batch, projectId: b.proj,
      });
      return { id: `${b.id}_p${k + 1}`, amount: amt, date, paymentMode: p.mode, referenceNumber: p.ref, recordedBy: OWNER_UID, recordedByName: OWNER_NAME, batchId: p.batch };
    });
    store.set('vendor_bills', b.id, {
      vendorId: vendor.id, vendorName: vendor.name, description: b.desc, lineItems: lineItems.length ? lineItems : undefined, amount,
      date: at(b.d, 10), dueDate,
      status: paid <= 0 ? 'Unpaid' : paid >= amount ? 'Paid' : 'Partial',
      paidAmount: paid, payments, projectId: b.proj,
      purchasedById: b.proj === 'proj_site2' ? W.ganesan : W.murugan,
      purchasedByName: b.proj === 'proj_site2' ? 'Ganesan R' : 'Murugan P',
      createdAt: at(b.d, 10), updatedAt: at(b.pays?.length ? b.pays[b.pays.length - 1].d : b.d, 15), ...ACTOR,
    });
  });

  // Attendance: three weeks, by site, at midnight -------------------------------------
  // Saved the way the app saves a day: ONE record per man per day, id `<man>_<date>`
  // (attendanceStore.saveRecord), so Undo and Remove work on a seeded day too.
  // Each man's week, Monday to Saturday. An entry with `parts` is one day split
  // between sites (UPGRADES 25) - the pay for the day is unchanged, each site carries
  // its part. Saravanan's men come with him: Bala's and Selvi's days carry his id.
  type Slot = string | { parts: [string, number][] };
  const S1 = 'proj_site1', S2 = 'proj_site2', S3 = 'proj_site3', S4 = 'proj_site4';
  const third = 1 / 3;
  const rota: Record<string, Slot[]> = {
    [W.saravanan]: [S1, S1, S1, S3, S3, S3],
    [W.bala]: [S1, S1, S1, S3, S3, S3],
    [W.selvi]: [S1, S1, S1, S1, S1, S1],
    // Raja works at THREE sites in a week, Thursday half and half - so one Saturday
    // payment to him divides between three sites (UPGRADES 26).
    [W.raja]: [S1, S2, S2, { parts: [[S2, 0.5], [S4, 0.5]] }, S4, S4],
    // Joseph bends steel for three slabs on Wednesdays - one day split three ways.
    [W.joseph]: [S2, S2, { parts: [[S1, third], [S2, third], [S3, third]] }, S1, S1, S1],
    [W.arumugam]: [S2, S2, S2, S2, S2, S2],
    [W.lakshmi]: [S2, S2, S2, S2, S4, S4],
  };
  const HEAD_OF: Record<string, string> = { [W.bala]: W.saravanan, [W.selvi]: W.saravanan };
  // Saravanan's unnamed helpers - nobody writes their names, and they are not all
  // worth the same: two at the residence (650 and 700), one at the godown.
  const helpersAt = (site: string) => (site === S1 ? { count: 2, rate: 650, amounts: [650, 700] } : { count: 1, rate: 650, amounts: [650] });

  const today = day(0);
  const thisSunday = today - new Date(today).getDay() * DAY;
  const firstDay = thisSunday - 14 * DAY; // two full weeks before this one
  const earned: Record<string, Record<number, number>> = {}; // man -> weekStart -> rupees
  const firstSite = (slot: Slot) => (typeof slot === 'string' ? slot : slot.parts[0][0]);
  /** The n-th working day (Mon-Sat) before today, at midnight. */
  const workdayBack = (n: number) => {
    let t = today;
    for (let k = 0; k < n; ) {
      t = startOfDay(t - DAY + 2 * HOUR);
      if (new Date(t).getDay() !== 0) k += 1;
    }
    return t;
  };

  Object.entries(rota).forEach(([wid, slots], w) => {
    const rate = workforce.find((x) => x.id === wid)!.dailyWage as number;
    for (let t = firstDay; t <= today; t += DAY) {
      const date = startOfDay(t + 2 * HOUR); // safe across a clock change
      const dow = new Date(date).getDay();
      if (dow === 0) continue; // Sunday off
      const slot = slots[dow - 1];
      const site = firstSite(slot);
      // Today is marked only at the residence, and never split - the rest is left to mark live.
      if (date === today && (site !== S1 || typeof slot !== 'string')) continue;
      const k = Math.round((date - firstDay) / DAY);
      const absent = (k * 7 + w * 3) % 23 === 0;
      const half = !absent && (k * 5 + w) % 17 === 5;
      const overtime = !absent && !half && (k + w * 2) % 11 === 3 ? 150 : 0;
      const wage = absent ? 0 : half ? rate / 2 : rate;
      const helpers = wid === W.saravanan && !absent ? helpersAt(site) : undefined;
      const helpersTotal = helpers ? helpers.amounts.reduce((s, a) => s + a, 0) : 0;
      const weekStart = date - dow * DAY;
      earned[wid] = earned[wid] ?? {};
      earned[wid][weekStart] = (earned[wid][weekStart] ?? 0) + wage + overtime + helpersTotal;
      store.set('attendance', `${wid}_${date}`, {
        projectId: site,
        siteParts: typeof slot === 'string' ? undefined : slot.parts.map(([projectId, share]) => ({ projectId, share })),
        date, workforceId: wid,
        status: absent ? 'Absent' : half ? 'Half-day' : 'Present',
        wagesEarned: wage, overtimeAmount: overtime || undefined,
        headId: HEAD_OF[wid], unnamedHelpers: helpers,
        notes: overtime ? 'Stayed back for the slab pour' : half ? 'Left after lunch' : undefined,
        createdAt: date + 18 * HOUR, createdBy: OWNER_UID,
      });
    }
  });

  // Contractors on a job price are marked too - present, with how many men he
  // brought - but never get a wage: their money runs through the contract (UPGRADES 18).
  const jobDays = (wid: string, site: string, count: number, men: number[], note: string) => {
    for (let n = 1; n <= count; n += 1) {
      const date = workdayBack(n);
      store.set('attendance', `${wid}_${date}`, {
        projectId: site, date, workforceId: wid, status: 'Present', paidByJob: true, menCount: men[(n - 1) % men.length],
        notes: n === 1 ? note : undefined, createdAt: date + 18 * HOUR, createdBy: OWNER_UID,
      });
    }
  };
  jobDays(W.kumar, S3, 6, [2, 3, 2], 'Fixing lights and switches — office block');
  jobDays(W.stephen, S2, 3, [2], 'Sump connection');

  // Days with NO site (UPGRADES 25): Hindi Babu's first three days were saved before
  // every day-paid man needed a site; the "Days with no site" page puts them right,
  // and offers the site of his nearest marked day. His fourth day has a site.
  [13, 12, 11].forEach((n) => {
    const date = workdayBack(n);
    store.set('attendance', `${W.hindi}_${date}`, {
      date, workforceId: W.hindi, status: 'Present', wagesEarned: 850,
      notes: n === 13 ? 'First day - came with the steel gang' : undefined, createdAt: date + 18 * HOUR, createdBy: OWNER_UID,
    });
  });
  store.set('attendance', `${W.hindi}_${workdayBack(10)}`, {
    projectId: S2, date: workdayBack(10), workforceId: W.hindi, status: 'Present', wagesEarned: 850,
    createdAt: workdayBack(10) + 18 * HOUR, createdBy: OWNER_UID,
  });
  // Monthly office staff may be marked with no site - this one is NOT on that list.
  store.set('attendance', `${W.priya}_${workdayBack(1)}`, {
    date: workdayBack(1), workforceId: W.priya, status: 'Present', createdAt: workdayBack(1) + 18 * HOUR, createdBy: OWNER_UID,
  });

  // To Pay Back: money workers spent out of their own pocket for the company -------
  const week1 = firstDay; // two weeks ago
  const week2 = firstDay + 7 * DAY; // last week
  const sat = (weekStart: number) => weekStart + 6 * DAY + 17 * HOUR;
  const payBack = (id: string, wid: string, projectId: string | null, date: number, amount: number, reason: string) => {
    const proj = projectId ? projById(projectId) : null;
    store.set('payBacks', id, {
      workforceId: wid, workforceName: wfName(wid), projectId: projectId ?? undefined, projectName: proj?.title,
      date, amount, reason, status: 'owed', createdAt: date + 2 * HOUR, createdBy: OWNER_UID, createdByName: OWNER_NAME,
    });
  };
  // Last week - repaid in Saturday's team payment below.
  payBack('pb_sar_1', W.saravanan, S1, week2 + 2 * DAY + 10 * HOUR, 300, 'Auto for the two helpers, up and down');
  payBack('pb_sar_2', W.saravanan, S3, week2 + 4 * DAY + 10 * HOUR, 850, 'Diesel for the mixer, from his own money');
  // Still owed.
  payBack('pb_sar_3', W.saravanan, S1, at(-2, 12), 420, 'Tea and snacks - slab day');
  payBack('pb_bala_1', W.bala, S1, at(-3, 12), 180, 'Binding wire 2 kg, urgent');
  // Kannan's "team" has no days at all - only what he and his driver spent.
  payBack('pb_kannan_1', W.kannan, S2, at(-6, 15), 2400, 'Diesel for the lorry - steel delivery');
  payBack('pb_velu_1', W.velu, S2, at(-6, 16), 1500, 'Loading coolie at the steel yard');
  payBack('pb_velu_2', W.velu, S3, at(-4, 16), 650, 'Toll and food - sand load');
  // A company expense typed in as a pay-back: the owner can tick it and "Move to Payments".
  payBack('pb_priya_1', W.priya, null, at(-5, 11), 1250, 'Printer ink and paper for the office');

  // Wages paid -------------------------------------------------------------------------
  // Written the way attendanceStore.payWages writes them: the payment AND its expense
  // together, and NO site on either (UPGRADES 26) - which sites a payment paid is worked
  // out from the days it paid, oldest first (lib/wageSplit.ts).
  let wageN = 0;
  const payWage = (
    wid: string, amount: number, date: number,
    opts: { advance?: boolean; method?: string; notes?: string; team?: { wid: string; amount: number }[]; payBackIds?: string[]; payBackAmount?: number } = {},
  ) => {
    const id = `wage_${(++wageN).toString().padStart(3, '0')}`;
    const name = wfName(wid);
    const expenseId = addExpense({
      category: opts.advance ? 'Labour Advance' : 'Labour/Contractor',
      description: opts.notes || (opts.advance ? `Advance to ${name}` : `Wages paid to ${name}`),
      amount, date, payeeType: 'workforce', payeeId: wid, payeeName: name,
      paidBy: 'Company cash', paymentMethod: opts.method ?? 'Cash', wagePaymentId: id,
    });
    store.set('wagePayments', id, {
      id, workforceId: wid, workforceName: name, amount, date, paymentMethod: opts.method ?? 'Cash',
      notes: opts.notes, isAdvance: opts.advance || undefined, expenseId,
      teamAllocations: opts.team?.map((t) => ({ workforceId: t.wid, workforceName: wfName(t.wid), amount: t.amount })),
      payBackIds: opts.payBackIds, payBackAmount: opts.payBackAmount,
      createdAt: date, createdBy: OWNER_UID, createdByName: OWNER_NAME,
    });
    (opts.payBackIds || []).forEach((pb) => store.update('payBacks', pb, { status: 'paid', paidByPaymentId: id, paidOn: date, updatedAt: date, updatedBy: OWNER_UID }));
    return id;
  };
  const e = (wid: string, ws: number) => earned[wid]?.[ws] ?? 0;
  const down = (n: number, step: number) => Math.floor(n / step) * step;
  const teamPay = (ws: number, opts: { payBackIds?: string[]; payBackAmount?: number; method?: string } = {}) => {
    const bala = down(e(W.bala, ws), 100);
    const selvi = down(e(W.selvi, ws), 100);
    const own = down(e(W.saravanan, ws), 500);
    payWage(W.saravanan, own + bala + selvi + (opts.payBackAmount ?? 0), sat(ws), {
      method: opts.method ?? 'UPI', notes: 'Saturday - Saravanan\'s team', team: [{ wid: W.bala, amount: bala }, { wid: W.selvi, amount: selvi }],
      payBackIds: opts.payBackIds, payBackAmount: opts.payBackAmount,
    });
  };

  // Two weeks ago: everyone settled in round hundreds; the team as ONE payment to its head.
  [W.raja, W.joseph, W.arumugam, W.lakshmi].forEach((wid) => {
    const a = down(e(wid, week1), 500);
    if (a > 0) payWage(wid, a, sat(week1));
  });
  teamPay(week1);
  // Last week:
  //  - Saravanan's team, with the two pay-backs he was owed (₹300 + ₹850);
  //  - Raja ONE payment for days at three sites, ₹400 short (the newest day stays part-due);
  //  - Joseph took an advance on Wednesday, the rest on Saturday;
  //  - Arumugam paid; Lakshmi not paid yet.
  teamPay(week2, { payBackIds: ['pb_sar_1', 'pb_sar_2'], payBackAmount: 1150 });
  payWage(W.raja, down(e(W.raja, week2), 100) - 400, sat(week2), { notes: 'Saturday settle-up' });
  payWage(W.joseph, 2000, week2 + 3 * DAY + 13 * HOUR, { advance: true, notes: 'Advance - family function' });
  payWage(W.joseph, Math.max(0, down(e(W.joseph, week2) - 2000, 500)), sat(week2));
  payWage(W.arumugam, down(e(W.arumugam, week2), 500), sat(week2));
  // This week: an advance to Saravanan this morning.
  payWage(W.saravanan, 1000, at(0, 9), { advance: true, notes: 'Advance - bike repair' });

  // Contractors: agreed scope, work logged, money paid (each payment also an Expense)
  const contracts: Rec[] = [
    { id: 'ca_kumar_site3', proj: 'proj_site3', wf: W.kumar, scope: 'Full electrical wiring — godown and office block', value: 120000, model: 'fixed', method: 'milestone', status: 'active', progress: 70,
      acts: [{ d: -55, t: 'Conduits laid in slab', p: 25 }, { d: -30, t: 'Wall chasing and boxes fixed', p: 25 }, { d: -8, t: 'Wiring pulled — office block', p: 20 }],
      pays: [{ d: -50, a: 40000, m: 'cash' }, { d: -12, a: 35000, m: 'UPI' }] },
    { id: 'ca_kumar_site1', proj: 'proj_site1', wf: W.kumar, scope: 'Electrical — conduits, wiring, fittings', value: 95000, model: 'fixed', method: 'milestone', status: 'active', progress: 20,
      acts: [{ d: -40, t: 'Ground floor slab conduits', p: 20 }], pays: [{ d: -39, a: 15000, m: 'cash' }] },
    { id: 'ca_stephen_site2', proj: 'proj_site2', wf: W.stephen, scope: 'Plumbing — water supply, drainage, sump connection', value: 144000, model: 'sqft', method: 'milestone', status: 'active', progress: 25,
      acts: [{ d: -24, t: 'Underground drainage lines', p: 15 }, { d: -7, t: 'Sump inlet and outlet', p: 10 }], pays: [{ d: -20, a: 40000, m: 'bank transfer' }] },
    { id: 'ca_mani_site4', proj: 'proj_site4', wf: W.mani, scope: 'Painting — putty, primer, 2 coats emulsion', value: 48000, model: 'fixed', method: 'full_job', status: 'active', progress: 40,
      acts: [{ d: -14, t: 'Putty and primer — kitchen and hall', p: 40 }], pays: [{ d: -13, a: 15000, m: 'cash' }] },
    { id: 'ca_mani_site5', proj: 'proj_site5', wf: W.mani, scope: 'Painting — whole villa, interior and exterior', value: 165000, model: 'sqft', method: 'full_job', status: 'completed', progress: 100,
      acts: [{ d: -150, t: 'Exterior two coats', p: 50 }, { d: -125, t: 'Interior finished', p: 50 }], pays: [{ d: -140, a: 80000, m: 'bank transfer' }, { d: -118, a: 85000, m: 'bank transfer' }] },
  ];
  contracts.forEach((c) => {
    const totalPaid = c.pays.reduce((s: number, p: Rec) => s + p.a, 0);
    store.set('contractorAssignments', c.id, {
      projectId: c.proj, workforceId: c.wf, assignedScope: c.scope, agreedValue: c.value,
      compensationModel: c.model, paymentMethod: c.method, status: c.status, totalPaid, progressPercentage: c.progress,
      createdAt: at(c.acts[0].d - 3, 10), updatedAt: at(c.acts[c.acts.length - 1].d, 17),
    });
    c.acts.forEach((a: Rec, k: number) =>
      store.set('contractorActivities', `${c.id}_act${k + 1}`, {
        assignmentId: c.id, projectId: c.proj, workforceId: c.wf, date: at(a.d, 17), description: a.t, progressAdded: a.p,
        createdAt: at(a.d, 17), createdBy: OWNER_UID,
      }),
    );
    c.pays.forEach((p: Rec, k: number) => {
      const date = at(p.d, 16);
      const payId = `${c.id}_pay${k + 1}`;
      // Linked both ways, exactly as contractorStore.addPayment writes them, so the
      // person's ledger counts each payment once and deleting the expense undoes it.
      const expenseId = addExpense({
        category: 'Labour/Contractor', description: `Paid ${wfName(c.wf)} — ${c.scope.split(' — ')[0]}`, amount: p.a, date,
        payeeType: 'workforce', payeeId: c.wf, payeeName: wfName(c.wf),
        paidBy: p.m === 'cash' ? 'Company cash' : p.m === 'UPI' ? 'Company UPI' : 'Company bank', paymentMethod: p.m, projectId: c.proj,
        contractorPaymentId: payId,
      });
      store.set('contractorPayments', payId, {
        assignmentId: c.id, projectId: c.proj, workforceId: c.wf, amount: p.a, date, paymentMode: p.m,
        notes: k === 0 ? 'First part payment' : undefined, expenseId, createdAt: date, createdBy: OWNER_UID,
      });
    });
  });

  // A LOOSE payment to someone who is owed (UPGRADES 16): ₹10,000 handed to Kumar at the
  // residence, recorded as a plain expense instead of against his contract there. Its
  // page offers "Count it against what is owed", which re-records it on the contract.
  addExpense({
    category: 'Labour/Contractor', description: 'Cash to Kumar - electrical', amount: 10000, date: at(-11, 16),
    payeeType: 'workforce', payeeId: W.kumar, payeeName: wfName(W.kumar), paidBy: 'Company cash', paymentMethod: 'Cash', projectId: 'proj_site1',
  });

  // Materials at each site (UPGRADES 13): what was counted still lying there, what was
  // moved between sites or to the company store, and what went back to the shop.
  // "Used" is worked out from the counts - never typed.
  const count = (id: string, projectId: string, productId: string, left: number, d: number, note?: string) => {
    const p = products.find((x) => x.id === productId)!;
    store.set('materialCounts', id, {
      projectId, productId, productName: p.name, unit: p.unit, quantityLeft: left, date: day(d), note,
      createdAt: at(d, 18), createdBy: OWNER_UID, createdByName: OWNER_NAME,
    });
  };
  count('mc_s1_opc', S1, 'prod_opc', 22, -3, 'Counted at the store room');
  count('mc_s1_ppc', S1, 'prod_ppc', 45, -3);
  count('mc_s1_tmt12', S1, 'prod_tmt12', 0.3, -3, 'Short lengths only');
  count('mc_s1_psand', S1, 'prod_psand', 1.5, -2);
  count('mc_s1_wire', S1, 'prod_wire', 26, -1);
  count('mc_s1_nails', S1, 'prod_nails', 17, -1);
  count('mc_s1_cover', S1, 'prod_cover', 380, -1);
  count('mc_s1_frames', S1, 'prod_doorframe', 4, -1, 'Two fixed on the ground floor');
  count('mc_s2_opc', S2, 'prod_opc', 8, -4);
  count('mc_s3_opc', S3, 'prod_opc', 35, -12);
  count('mc_s5_vitrified', 'proj_site5', 'prod_vitrified', 120, -115, 'Left over at handover');
  const move = (id: string, productId: string, fromSite: string, toSite: string, quantity: number, d: number, note: string) => {
    const p = products.find((x) => x.id === productId)!;
    // At the price paid on the bills it came from (the average rate), fixed on the record.
    const lines = store.all('vendor_bills').filter((b) => b.projectId === fromSite).flatMap((b) => (b.lineItems || []) as Rec[]).filter((l) => l.productId === productId);
    const qty = lines.reduce((s, l) => s + l.quantity, 0);
    const rate = qty ? Math.round(lines.reduce((s, l) => s + l.amount, 0) / qty) : 0;
    store.set('materialTransfers', id, {
      productId, productName: p.name, unit: p.unit, fromSite, toSite, quantity, rate, amount: Math.round(quantity * rate), date: day(d), note,
      createdAt: at(d, 17), createdBy: OWNER_UID, createdByName: OWNER_NAME,
    });
  };
  move('mt_opc_s3_s2', 'prod_opc', S3, S2, 10, -10, 'Short of cement for the clinic slab');
  move('mt_vit_s5_store', 'prod_vitrified', 'proj_site5', '__store__', 40, -100, 'Good tiles - kept for the next job');
  RETURNS.forEach((r) => {
    const bill = store.get('vendor_bills', r.bill)!;
    const line = (bill.lineItems as Rec[]).find((l) => l.productId === r.product)!;
    const p = products.find((x) => x.id === r.product)!;
    const proj = projById(bill.projectId);
    store.set('materialReturns', r.id, {
      billId: r.bill, vendorId: bill.vendorId, vendorName: bill.vendorName, projectId: bill.projectId, projectName: proj.title,
      date: at(r.d, 15), amount: Math.round(r.qty * line.rate), productId: r.product, productName: p.name, quantity: r.qty, unit: p.unit,
      reason: r.reason, settlement: 'reduceBill', createdAt: at(r.d, 15), createdBy: OWNER_UID, createdByName: OWNER_NAME,
    });
  });

  // Supervisor's site cash: an advance, and what he says he spent from it ----------
  const advExp = addExpense({
    category: 'Supervisor Advance', description: 'Site cash advance to Murugan', amount: 25000, date: at(-8, 9),
    payeeType: 'workforce', payeeId: W.murugan, payeeName: 'Murugan P', paidBy: 'Company cash', paymentMethod: 'Cash',
  });
  store.set('supervisorAdvances', 'sadv_1', { workforceId: W.murugan, amount: 25000, date: at(-8, 9), notes: 'Weekly site cash', expenseId: advExp, createdAt: at(-8, 9), createdBy: OWNER_UID, createdByName: OWNER_NAME });
  [
    { proj: 'proj_site1', amt: 3200, d: -7, t: 'Diesel + mixer operator bata' },
    { proj: 'proj_site3', amt: 5400, d: -6, t: 'Sand 1 unit (cash load)' },
    { proj: 'proj_site1', amt: 2650, d: -5, t: 'Cover blocks and binding wire' },
    { proj: 'proj_site3', amt: 1850, d: -4, t: 'Tea and lunch — slab day' },
    { proj: 'proj_site1', amt: 1500, d: -2, t: 'Water tanker for curing' },
    { proj: 'proj_site3', amt: 2300, d: -1, t: 'Electrical small items' },
  ].forEach((s, k) =>
    store.set('supervisorSpends', `sspend_${k + 1}`, {
      workforceId: W.murugan, projectId: s.proj, amount: s.amt, description: s.t, date: at(s.d, 14),
      createdAt: at(s.d, 14), createdBy: 'demo_supervisor_uid', createdByName: 'Murugan P',
    }),
  );

  // Everyday spending: cash materials, fuel, equipment, office, salaries ------------
  const pay = (paidBy: string) => (paidBy === 'Company bank' ? 'Bank transfer' : paidBy === 'Company UPI' ? 'UPI' : 'Cash');
  const everyday: [string | null, string, string, number, string, number, string][] = [
    // [project, category, description, amount, paid to, days ago, paid by]
    ['proj_site4', 'Materials', 'Cement 10 bags (urgent, cash)', 4400, 'Local cement shop', -16, 'Company cash'],
    ['proj_site2', 'Materials', 'PVC pipes and fittings', 3850, 'Sri Balaji Hardware', -11, 'Company cash'],
    ['proj_site1', 'Materials', 'Shuttering oil and nails', 1900, 'Sri Balaji Hardware', -9, 'Company cash'],
    ['proj_site1', 'Fuel/Travel', 'Diesel for concrete mixer', 1800, 'IOC Petrol Bunk', -10, 'Company cash'],
    ['proj_site2', 'Fuel/Travel', 'Lorry hire — shuttering material', 3500, 'Ravi Transport', -15, 'Company UPI'],
    ['proj_site4', 'Fuel/Travel', 'Auto fare — tiles pickup', 450, 'Auto stand', -27, 'Company cash'],
    ['proj_site2', 'Equipment', 'Concrete mixer hire — 4 days', 6000, 'Kanya Equipment Hire', -19, 'Company UPI'],
    ['proj_site1', 'Equipment', 'Needle vibrator hire', 1800, 'Kanya Equipment Hire', -37, 'Company cash'],
    ['proj_site2', 'Other', 'Pooja for slab casting', 2500, 'Temple priest', -26, 'Company cash'],
    ['proj_site1', 'Other', 'Tea and snacks for workers', 620, 'Local tea shop', -3, 'Company cash'],
    [null, 'Office', 'Office rent — this month', 12000, 'Building owner', -1, 'Company bank'],
    [null, 'Office', 'Office rent — last month', 12000, 'Building owner', -31, 'Company bank'],
    [null, 'Office', 'Electricity bill — office', 2140, 'TNEB', -12, 'Company UPI'],
    [null, 'Office', 'Internet — office', 799, 'BSNL Fibre', -14, 'Company UPI'],
    [null, 'Office', 'Stationery and printing', 1650, 'Sakthi Printers', -22, 'Company cash'],
  ];
  everyday.forEach(([proj, cat, desc, amt, payee, d, by]) =>
    addExpense({ projectId: proj ?? undefined, category: cat, description: desc, amount: amt, date: at(d, 13), payeeType: 'other', payeeName: payee, paidBy: by, paymentMethod: pay(by) }),
  );
  // Salaries on the 1st of this month and last month.
  const first = new Date(today);
  first.setDate(1);
  const firstThis = startOfDay(first.getTime()) + 11 * HOUR;
  first.setMonth(first.getMonth() - 1);
  const firstLast = startOfDay(first.getTime()) + 11 * HOUR;
  [firstLast, firstThis].forEach((date) =>
    [W.murugan, W.ganesan, W.priya].forEach((wid) =>
      addExpense({
        category: 'Salary', description: `Salary — ${wfName(wid)}`, amount: workforce.find((w) => w.id === wid)!.monthlySalary,
        date, payeeType: 'workforce', payeeId: wid, payeeName: wfName(wid), paidBy: 'Company bank', paymentMethod: 'Bank transfer',
      }),
    ),
  );
  // Earlier months of work at each site, before the records above - so a site's
  // spend matches how far along it is, and the profit view tells a true story.
  const earlier: [string, string, string, number, number][] = [
    ['proj_site1', 'Materials', 'Cement, steel and blue metal — foundation', 420000, -88],
    ['proj_site1', 'Labour/Contractor', 'Labour — foundation and plinth (weekly settle-ups)', 260000, -75],
    ['proj_site1', 'Materials', 'Steel and cement — ground floor slab', 390000, -52],
    ['proj_site1', 'Labour/Contractor', 'Labour — ground floor columns and slab', 210000, -45],
    ['proj_site2', 'Materials', 'Foundation materials', 380000, -50],
    ['proj_site2', 'Labour/Contractor', 'Labour — excavation, foundation, plinth', 240000, -40],
    ['proj_site3', 'Materials', 'Foundation and structure materials', 690000, -125],
    ['proj_site3', 'Labour/Contractor', 'Labour — foundation and structure', 420000, -110],
    ['proj_site3', 'Materials', 'Roofing sheets and purlins', 310000, -80],
    ['proj_site3', 'Labour/Contractor', 'Labour — blockwork and plastering', 230000, -62],
    ['proj_site4', 'Labour/Contractor', 'Demolition and debris removal', 38000, -68],
    ['proj_site4', 'Materials', 'Waterproofing chemicals and plumbing', 46000, -55],
    ['proj_site4', 'Labour/Contractor', 'Labour — kitchen and bathroom rework', 72000, -44],
    ['proj_site5', 'Materials', 'All materials — foundation to roof', 1180000, -330],
    ['proj_site5', 'Labour/Contractor', 'All labour — foundation to roof', 690000, -300],
    ['proj_site5', 'Materials', 'Finishing — tiles, doors, sanitary, electrical', 410000, -180],
    ['proj_site5', 'Labour/Contractor', 'Finishing labour', 120000, -150],
    ['proj_site6', 'Materials', 'All materials', 2460000, -420],
    ['proj_site6', 'Labour/Contractor', 'All labour', 1380000, -380],
    ['proj_site6', 'Materials', 'Finishing — flooring, doors, toilets', 420000, -290],
  ];
  earlier.forEach(([proj, cat, desc, amt, d]) =>
    addExpense({ projectId: proj, category: cat, description: desc, amount: amt, date: at(d, 12), payeeType: 'other', payeeName: cat === 'Materials' ? 'Various shops' : 'Site workers', paidBy: 'Company bank', paymentMethod: 'Bank transfer', notes: 'Summary of the month' }),
  );

  // Leads ---------------------------------------------------------------------------
  leads.forEach((l, i) =>
    store.set('leads', l.id, {
      name: l.name, phone: l.phone, source: l.source, workType: l.workType, projectCategory: l.cat,
      siteAddress: l.addr, requirements: l.req, estimatedBudget: l.budget, status: l.status,
      nextFollowUp: l.follow === null ? undefined : at(l.follow, 10), notes: l.notes,
      assignedStaffId: OWNER_UID,
      createdAt: at(-60 + i * 5, 10), updatedAt: at(-2, 12), createdBy: OWNER_UID,
    }),
  );

  seedQuotationsAndAgreements();

  // Notifications (the bell, and the dashboard's alerts) ------------------------------
  [
    { t: 'Payment due — Dr. Jose Mathew', m: 'First floor slab milestone (₹12,40,000) falls due this week.', type: 'Payment Due', d: -1, read: false, rel: 'proj_site2' },
    { t: 'Beena House is running late', m: 'Bathroom slab re-done after the waterproofing test. Handover moves by about 3 weeks.', type: 'Work Pending', d: -2, read: false, rel: 'proj_site4' },
    { t: 'Ground floor slab completed', m: 'Ramesh Residence — slab cast and curing started.', type: 'Milestone Completed', d: -5, read: true, rel: 'proj_site1' },
    { t: 'Ganapathy Steels — bill due this week', m: '₹1,22,400 for TMT 12mm falls due this week. Three more bills are open.', type: 'Payment Due', d: -3, read: false, rel: 'ven_ganapathy' },
    { t: 'Agreement sent to Kavitha Selvaraj', m: 'Waiting for her signature. Work planned to start in two weeks.', type: 'System', d: -6, read: true, rel: 'proj_site7' },
    { t: 'Warranty visit — Priya & Arun Villa', m: 'Customer reported a small seepage in the first floor bathroom. Plumber to visit.', type: 'Work Pending', d: -9, read: true, rel: 'proj_site5' },
  ].forEach((n, i) =>
    store.set('notifications', `notif_${i + 1}`, {
      title: n.t, message: n.m, type: n.type, isRead: n.read, relatedEntityId: n.rel, createdAt: at(n.d, 9 + i),
    }),
  );
}

// --- quotations and agreements --------------------------------------------------

interface SpecItem { name: string; description: string; mixRatio?: string; brandOptions?: string; maxRateCap?: number }
const HOUSE_ITEMS: SpecItem[] = [
  { name: 'RCC COLUMN FOOTING', description: 'M20 reinforced cement concrete with 20mm broken granite, as per structural drawing.', mixRatio: '1:1.5:3', brandOptions: 'Ramco / Sankar / Dalmia' },
  { name: 'BASEMENT', description: 'Size stone masonry basement 2 ft high with plinth beam and anti-termite treatment.', mixRatio: '1:6' },
  { name: 'RCC FRAME STRUCTURE', description: 'M20 columns, beams, lintels and roof slab with Fe550 TMT bars.', mixRatio: '1:1.5:3', brandOptions: 'Kamachi / ARS / Tata Tiscon' },
  { name: 'BRICKWORK', description: '9" outer walls and 4.5" partition walls in solid concrete blocks.', mixRatio: '1:6' },
  { name: 'PLASTERING', description: 'Internal 12mm and external 20mm plaster with sponge finish.', mixRatio: '1:4 / 1:5' },
  { name: 'FLOORING', description: 'Vitrified tiles for all rooms; anti-skid tiles in toilets and sit-out.', brandOptions: 'Kajaria / Somany / Johnson', maxRateCap: 60 },
  { name: 'DOORS', description: 'Main door in teak wood frame and shutter; other doors in teak frame with flush shutters.', brandOptions: 'Teak (main) / Greenply flush', maxRateCap: 28000 },
  { name: 'WINDOWS', description: 'UPVC sliding windows with mosquito mesh and MS grill.', brandOptions: 'Fenesta / Encraft' },
  { name: 'ELECTRICAL', description: 'Concealed FR wiring, modular switches, 1 AC point per bedroom.', brandOptions: 'Finolex wires / Anchor Roma switches' },
  { name: 'PLUMBING', description: 'CPVC concealed lines, PVC drainage, 1,000 L overhead tank.', brandOptions: 'Ashirvad / Supreme' },
  { name: 'PAINTING', description: 'Putty, primer and two coats emulsion inside; weather-proof emulsion outside.', brandOptions: 'Asian Paints / Berger' },
  { name: 'SUMP & SEPTIC TANK', description: '6,000 L sump and septic tank with soak pit.' },
];
/** The lines that differ from a house, by name; the rest of the specification is the same. */
const CLINIC_LINES: SpecItem[] = [
  { name: 'FLOORING', description: 'Vitrified tiles in the waiting hall, consulting rooms and passages; anti-skid tiles in toilets and on the steps.', brandOptions: 'Kajaria / Somany / Johnson', maxRateCap: 60 },
  { name: 'DOORS', description: 'Toughened glass door at the entrance; flush doors with laminate for the consulting rooms; PVC doors in toilets.', brandOptions: 'Saint-Gobain / Greenply' },
  { name: 'ELECTRICAL', description: 'Concealed FR wiring, modular switches, 1 AC point per consulting room, separate inverter line.', brandOptions: 'Finolex wires / Anchor Roma switches' },
  { name: 'PLUMBING', description: 'CPVC concealed lines, PVC drainage, a wash basin point in every consulting room, 2,000 L overhead tank.', brandOptions: 'Ashirvad / Supreme' },
];
const SCHOOL_LINES: SpecItem[] = [
  { name: 'FLOORING', description: 'Vitrified tiles in classrooms and staff room; anti-skid tiles in toilets and verandah.', brandOptions: 'Kajaria / Somany / Johnson', maxRateCap: 55 },
  { name: 'DOORS', description: 'Flush doors in hardwood frames for classrooms and staff room; PVC doors in toilets.', brandOptions: 'Greenply flush' },
  { name: 'WINDOWS', description: 'Steel windows with MS grill, two on each side of every classroom.' },
  { name: 'ELECTRICAL', description: 'Concealed FR wiring, 4 fan points and 6 light points per classroom, bell and speaker line.', brandOptions: 'Finolex wires / Anchor Roma switches' },
  { name: 'PLUMBING', description: 'CPVC lines and PVC drainage for the toilet block, wash area with taps, 3,000 L overhead tank.', brandOptions: 'Ashirvad / Supreme' },
  { name: 'SUMP & SEPTIC TANK', description: '10,000 L sump and septic tank with soak pit.' },
];
const GODOWN_ITEMS: SpecItem[] = [
  { name: 'RCC COLUMN FOOTING', description: 'M20 footings and pedestals with anchor bolts for the steel columns, as per structural drawing.', mixRatio: '1:1.5:3', brandOptions: 'Ramco / Sankar / Dalmia' },
  { name: 'PLINTH AND FILLING', description: 'RCC plinth beam; earth filling up to floor level, compacted in layers, with anti-termite treatment.', mixRatio: '1:1.5:3' },
  { name: 'STEEL COLUMNS AND ROOF TRUSSES', description: 'MS columns, trusses and purlins fabricated and erected; red oxide primer and two coats of enamel.', brandOptions: 'Tata Structura / Apollo' },
  { name: 'ROOFING', description: 'Colour-coated roofing sheets 0.50 mm with ridge cover, gutters and rainwater pipes.', brandOptions: 'JSW / Tata BlueScope' },
  { name: 'WALLS', description: 'Solid concrete block walls with RCC bands, plastered inside and outside.', mixRatio: '1:6' },
  { name: 'OFFICE BLOCK', description: 'Office room, record room and one toilet; M20 columns and roof slab with Fe550 TMT bars.', mixRatio: '1:1.5:3', brandOptions: 'Kamachi / ARS / Tata Tiscon' },
  { name: 'FLOORING', description: 'Godown: 6" concrete floor with trowel finish and cut joints. Office: vitrified tiles.', brandOptions: 'Kajaria / Somany / Johnson', maxRateCap: 50 },
  { name: 'SHUTTERS AND DOORS', description: 'Two MS rolling shutters 12 ft x 12 ft with gear; flush door for the office, PVC door in the toilet.' },
  { name: 'WINDOWS AND VENTILATION', description: 'Aluminium sliding windows in the office; louvres and roof ventilators in the godown.' },
  { name: 'ELECTRICAL', description: '3-phase panel board, LED high-bay lights in the godown, concealed wiring and fan points in the office.', brandOptions: 'Finolex wires / Anchor Roma switches' },
  { name: 'PLUMBING', description: 'Office toilet and wash basin, 1,000 L overhead tank, septic tank with soak pit.', brandOptions: 'Ashirvad / Supreme' },
  { name: 'PAINTING', description: 'Weather-proof emulsion outside; two coats of emulsion in the office and godown walls.', brandOptions: 'Asian Paints / Berger' },
];
const specItems = (spec?: QuoteSeed['spec']): SpecItem[] => {
  if (spec === 'godown') return GODOWN_ITEMS;
  const own = spec === 'clinic' ? CLINIC_LINES : spec === 'school' ? SCHOOL_LINES : [];
  return HOUSE_ITEMS.map((it) => own.find((x) => x.name === it.name) ?? it);
};

const LABOUR_SCOPE = [
  ['Earth work excavation for column foundation', "6'-0\" depth"],
  ['PCC below column foundation', '4" thick'],
  ['RCC column footing, column and plinth beam', ''],
  ['Basement masonry and filling', "2'-0\" high"],
  ['RCC columns, beams, lintels and roof slab (centering included)', ''],
  ['Brick work — 9" and 4.5" walls', ''],
  ['Plastering — inside and outside', ''],
  ['Floor and wall tile laying (tiles by client)', ''],
];

/** "6'-6\"" -> 6.5 feet. Quantities are worked out the way the bill screen does. */
const feet = (v: string) => {
  const m = v.match(/^(\d+)'(?:-?(\d+)")?$/);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 12 : 0) : Number(v) || 1;
};

function measurementGroups(prefix: string) {
  const item = (id: string, description: string, unitRate: number, dims: [string, string, string, string, number][], order: number) => {
    const dimensions = dims.map(([d, l, w, h, nos], k) => ({
      id: `${id}_d${k + 1}`, description: d, length: l, width: w, height: h, nos,
      quantity: Math.round(feet(l) * feet(w) * (h ? feet(h) : 1) * nos * 100) / 100,
    }));
    const totalQuantity = Math.round(dimensions.reduce((s, x) => s + x.quantity, 0) * 100) / 100;
    return { id, description, order, unitRate, dimensions, totalQuantity, amount: Math.round(totalQuantity * unitRate) };
  };
  return [
    {
      id: `${prefix}_g1`, name: 'Compound wall', order: 1,
      items: [
        item(`${prefix}_i1`, 'Earth work excavation for wall footing', 28, [['Front', "60'", "2'-0\"", "2'-6\"", 1], ['Sides', "45'", "2'-0\"", "2'-6\"", 2]], 1),
        item(`${prefix}_i2`, 'PCC 1:4:8 below footing', 135, [['Front', "60'", "2'-0\"", "0'-4\"", 1], ['Sides', "45'", "2'-0\"", "0'-4\"", 2]], 2),
        item(`${prefix}_i3`, 'Block work 8" thick, plastered both sides', 92, [['Front', "60'", "5'-0\"", '', 1], ['Sides', "45'", "5'-0\"", '', 2]], 3),
      ],
    },
    {
      id: `${prefix}_g2`, name: 'Portico and sit-out', order: 2,
      items: [
        item(`${prefix}_i4`, 'RCC columns 12" x 12"', 520, [['C1 – C4', "1'-0\"", "1'-0\"", "10'-0\"", 4]], 1),
        item(`${prefix}_i5`, 'RCC roof slab 5" thick', 340, [['Portico', "14'-0\"", "12'-0\"", '', 1], ['Sit-out', "10'-0\"", "8'-0\"", '', 1]], 2),
      ],
    },
  ];
}

const NOTES_FULL = 'Exclusions:\n1. Plan approval and EB connection charges.\n2. Any extra works not specified above.\n\nPayment Terms: As per work progress (schedule in the agreement).\nTaxes: GST as applicable.\nValidity: This quotation is valid for 30 days.';
const NOTES_LABOUR = "Exclusions:\n1. Curing of concrete/masonry is client's responsibility.\n2. Temporary EB connection & water supply to be provided by client.\n3. Accommodation for labour is not included.\n\nValidity: This quotation is valid for 15 days.\n\nDaily Rates for Extra Works:\n- Mason: Rs. 1,100/day\n- Helper: Rs. 750/day";
const NOTES_MEAS = 'Payment Terms: Due within 7 days of bill submission.\nValidity: Rates are valid for the duration of the current phase.';

interface QuoteSeed {
  id: string; customerId: string; projectId?: string; type: 'labour' | 'full_spec' | 'measurement' | 'freeform';
  client: string; site: string; subject: string; status: string;
  versions: { d: number; subject?: string; rate?: number; labourRates?: [number, number] }[];
  /** Full quotations only: what is being built, when it is not a house. */
  spec?: 'clinic' | 'school' | 'godown';
  /** Labour quotations only: the scope lines, when not the standard house scope. */
  scope?: string[][];
}

const quotes: QuoteSeed[] = [
  { id: 'q_priya', customerId: 'cust_priya', projectId: 'proj_site5', type: 'full_spec', client: 'Priya & Arun Raj', site: 'Asaripallam Villa', subject: 'Construction of G+1 villa — 2,100 sq ft', status: 'Accepted', versions: [{ d: -480, rate: 1520 }] },
  { id: 'q_stmary', customerId: 'cust_stmary', projectId: 'proj_site6', type: 'full_spec', spec: 'school', client: "St. Mary's Matric School", site: 'Eraniel — Classroom Block', subject: 'Six-classroom block — 4,600 sq ft', status: 'Accepted', versions: [{ d: -570, rate: 1220 }, { d: -555, rate: 1175, subject: 'Six-classroom block — revised after committee meeting' }] },
  { id: 'q_sunrise', customerId: 'cust_sunrise', projectId: 'proj_site3', type: 'full_spec', client: 'Sunrise Enterprises', site: 'Kottar Godown', spec: 'godown', subject: 'Godown with office block — 2,950 sq ft', status: 'Accepted', versions: [{ d: -160, rate: 1040 }, { d: -150, rate: 1000, subject: 'Godown with office block — final' }] },
  { id: 'q_sunrise_labour', customerId: 'cust_sunrise', type: 'labour', client: 'Sunrise Enterprises', site: 'Kottar — second godown', subject: 'Second godown — labour only (enquiry)', status: 'Draft', versions: [{ d: -10, labourRates: [320, 0] }],
    scope: [['Earth work excavation for column footings', "5'-0\" depth"], ['PCC below footings', '4" thick'], ['RCC footings and pedestals (anchor bolts by client)', ''], ['Plinth beam and earth filling', ''], ['Block walls with RCC bands', "10'-0\" high"], ['Plastering — inside and outside', ''], ['Concrete floor with trowel finish', '6" thick']] },
  { id: 'q_ramesh', customerId: 'cust_ramesh', projectId: 'proj_site1', type: 'full_spec', client: 'Ramesh & Latha', site: 'Vadasery Extension', subject: 'Construction of G+1 residence — 1,850 sq ft', status: 'Accepted', versions: [{ d: -118, rate: 2150 }, { d: -108, rate: 2050, subject: 'G+1 residence — revised rate after site discussion' }, { d: -102, rate: 2027, subject: 'G+1 residence — final' }] },
  { id: 'q_beena', customerId: 'cust_beena', projectId: 'proj_site4', type: 'freeform', client: 'Beena Thomas', site: 'Thuckalay', subject: 'Kitchen, bathrooms and flooring renovation', status: 'Accepted', versions: [{ d: -86 }, { d: -80, subject: 'Renovation — granite counter added' }, { d: -76, subject: 'Renovation — final' }] },
  { id: 'q_jose', customerId: 'cust_jose', projectId: 'proj_site2', type: 'full_spec', spec: 'clinic', client: 'Dr. Jose Mathew', site: 'Parvathipuram Clinic', subject: 'Two-storey clinic — 2,400 sq ft', status: 'Accepted', versions: [{ d: -75, rate: 2690 }, { d: -64, rate: 2583, subject: 'Two-storey clinic — final' }] },
  { id: 'q_ramesh_extra', customerId: 'cust_ramesh', projectId: 'proj_site1', type: 'measurement', client: 'Ramesh & Latha', site: 'Vadasery Extension', subject: 'Extra work bill — compound wall, portico and sit-out', status: 'Sent', versions: [{ d: -34 }] },
  { id: 'q_kavitha', customerId: 'cust_kavitha', projectId: 'proj_site7', type: 'full_spec', client: 'Kavitha Selvaraj', site: 'Suchindram', subject: 'Construction of G+1 residence — 2,250 sq ft', status: 'Accepted', versions: [{ d: -30, rate: 2080 }, { d: -14, rate: 2000, subject: 'G+1 residence — final' }] },
  { id: 'q_jose_parking', customerId: 'cust_jose', projectId: 'proj_site2', type: 'labour', client: 'Dr. Jose Mathew', site: 'Parvathipuram Clinic', subject: 'Covered parking shed — labour only', status: 'Rejected', versions: [{ d: -21, labourRates: [380, 0] }],
    scope: [['Excavation for column footings', "4'-0\" depth"], ['PCC and RCC column footings', ''], ['RCC columns up to roof level', "12'-0\" high"], ['MS truss erection (truss supplied by client)', ''], ['Roofing sheet fixing with J-bolts', ''], ['Floor — PCC with trowel finish', '4" thick']] },
  // Pre-sale: a customer with no project yet - lands under "Not linked to a project yet".
  { id: 'q_anand', customerId: 'cust_anand', type: 'full_spec', client: 'Anand Krishnan', site: 'Ozhuginasery', subject: '2BHK house — 1,200 sq ft', status: 'Sent', versions: [{ d: -12, rate: 1950 }, { d: -4, rate: 1890, subject: '2BHK house — revised rate' }] },
];

function quotationBody(q: QuoteSeed, v: QuoteSeed['versions'][number], prefix: string): Rec {
  if (q.type === 'full_spec') {
    return {
      fullSpecRate: v.rate,
      fullSpecItems: specItems(q.spec).map((it, k) => ({ id: `${prefix}_f${k + 1}`, order: k + 1, ...it })),
      notes: NOTES_FULL, contractorName: COMPANY.name,
    };
  }
  if (q.type === 'labour') {
    const [gf, ff] = v.labourRates ?? [450, 420];
    return {
      labourItems: [{ id: `${prefix}_l1`, floor: 'Ground Floor', ratePerSqft: gf }, ...(ff ? [{ id: `${prefix}_l2`, floor: 'First Floor', ratePerSqft: ff }] : [])],
      labourScope: (q.scope ?? LABOUR_SCOPE).map(([d, m], k) => ({ id: `${prefix}_s${k + 1}`, description: d, measurement: m, order: k + 1 })),
      notes: NOTES_LABOUR,
    };
  }
  if (q.type === 'measurement') {
    return { measurementGroups: measurementGroups(prefix), measurementColumns: [], notes: NOTES_MEAS };
  }
  // Letter-pad renovation quotation.
  const cols = [
    { id: 'c1', name: 'S.No', align: 'left', width: 8 },
    { id: 'c2', name: 'Description of work', align: 'left' },
    { id: 'c3', name: 'Quantity', align: 'left', width: 16 },
    { id: 'c4', name: 'Amount (Rs.)', align: 'right', width: 16 },
  ];
  const rows: [string, string, string][] = [
    ['Demolition of old kitchen counter, tiles and debris removal', 'Lump sum', '38,000'],
    ['Waterproofing — two bathrooms (chemical + screed)', '96 sq ft', '42,000'],
    ['Wall tiles — kitchen and bathrooms', '420 sq ft', '1,18,000'],
    ['Anti-skid floor tiles — bathrooms', '180 sq ft', '46,000'],
    ['Vitrified flooring — hall and two bedrooms', '640 sq ft', '1,72,000'],
    ['Granite kitchen counter with sink cut-out', '22 running ft', '96,000'],
    ['Plumbing — concealed CPVC lines and fittings', 'Lump sum', '1,24,000'],
    ['Electrical — kitchen points, exhaust, geyser points', 'Lump sum', '78,000'],
    ['Painting — kitchen, hall, bathrooms', 'Lump sum', '1,76,000'],
  ];
  const showRows = v.subject?.includes('final') || v.subject?.includes('granite') ? rows : rows.filter((r) => !r[0].startsWith('Granite'));
  return {
    freeformTitle: 'Statement of Work',
    freeformColumns: cols,
    freeformRows: showRows.map((r, k) => ({ id: `${prefix}_r${k + 1}`, cells: { c1: String(k + 1), c2: r[0], c3: r[1], c4: r[2] } })),
    freeformSummary: showRows === rows ? 'Total : Rs. 8,90,000 (Eight lakh ninety thousand only)' : 'Total : Rs. 7,94,000 (Seven lakh ninety-four thousand only)',
    paymentSchedule: [
      { id: `${prefix}_ps1`, description: 'Advance on signing', percentage: 30, amount: showRows === rows ? 267000 : 238200 },
      { id: `${prefix}_ps2`, description: 'On completion of kitchen', percentage: 40, amount: showRows === rows ? 356000 : 317600 },
      { id: `${prefix}_ps3`, description: 'On handover', percentage: 30, amount: showRows === rows ? 267000 : 238200 },
    ],
    notes: 'Tiles and sanitary ware as per the brand chosen by the client. Rates include labour and material.',
  };
}

function seedQuotationsAndAgreements(): void {
  // Numbered in the order they were first made, like the real counter does.
  const ordered = [...quotes].sort((a, b) => a.versions[0].d - b.versions[0].d);
  ordered.forEach((q, n) => {
    const number = `TB/Q/${yearOf(at(q.versions[0].d, 11))}/${pad4(n + 1)}`;
    const vids = q.versions.map((_, i) => `${q.id}_v${i + 1}`);
    const latest = q.versions[q.versions.length - 1];
    store.set('quotations', q.id, {
      customerId: q.customerId, leadId: '', projectId: q.projectId ?? '', currentVersionId: vids[vids.length - 1],
      status: q.status, type: q.type, quotationNumber: number, clientName: q.client, siteName: q.site,
      subject: latest.subject ?? q.subject, versionCount: q.versions.length,
      createdAt: at(q.versions[0].d, 11), updatedAt: at(latest.d, 16),
    });
    q.versions.forEach((v, i) => {
      const body = quotationBody(q, v, vids[i]);
      store.set(`quotations/${q.id}/versions`, vids[i], {
        familyId: q.id, versionNumber: i + 1, quotationNumber: number, type: q.type, date: at(v.d, 11),
        subject: v.subject ?? q.subject, clientName: q.client, siteName: q.site,
        validityText: '', exclusions: '', paymentTerms: '', notes: '',
        ...body,
        companySnapshot: { ...COMPANY }, language: 'en', showOwnerSignature: true,
        isLocked: i < q.versions.length - 1, createdAt: at(v.d, 11), createdBy: OWNER_UID,
      });
    });
  });
  store.set('settings', 'quotationCounter', { current: quotes.length, prefix: 'TB/Q', year: YEAR });

  // Agreements -------------------------------------------------------------------
  const TERMS = [
    '1. Work will be carried out as per the approved drawings and the specification in the quotation.',
    '2. Any change asked for after signing is extra work, quoted and agreed in writing before it is done.',
    '3. Payments are due within 7 days of each stage being completed.',
    '4. Delays caused by rain, material shortage or client changes extend the completion date accordingly.',
    '5. Structural warranty of 1 year from handover for workmanship defects.',
  ].join('\n');
  const stageSchedule = (projId: string, total: number) =>
    [
      ['Advance on signing', 10, 0],
      ['Foundation and plinth complete', 20, 1],
      ['Ground floor roof slab', 20, 2],
      ['First floor roof slab', 20, 2],
      ['Brickwork and plastering', 15, 3],
      ['Handover', 15, 5],
    ].map(([d, pct, st], k) => ({
      id: `${projId}_ms${k + 1}`, description: d as string, percentage: pct as number,
      amount: Math.round((total * (pct as number)) / 100), // The advance is due on signing, not when any stage finishes.
      linkedStageId: st ? `${projId}_stage_${st}` : undefined,
    }));
  /** Sunrise agreed round sums, not percentages: they add up to ₹29,50,000. */
  const sunriseSchedule = [
    ['Advance on signing', 450000, 0],
    ['Foundation and plinth complete', 800000, 1],
    ['Steel columns and roof trusses', 700000, 2],
    ['Walls and plastering', 400000, 3],
    ['Electrical and plumbing complete', 295000, 4],
    ['Handover', 305000, 5],
  ].map(([d, amount, st], k) => ({
    id: `proj_site3_ms${k + 1}`, description: d as string, percentage: Math.round(((amount as number) / 2950000) * 10000) / 100,
    amount: amount as number, linkedStageId: st ? `proj_site3_stage_${st}` : undefined,
  }));
  const agreements: Rec[] = [
    { id: 'agr_sunrise', q: 'q_sunrise', proj: 'proj_site3', cust: 'cust_sunrise', client: 'Sunrise Enterprises', site: 'Kottar Godown', total: 2950000, d: -145, status: 'Signed', subject: 'Godown with office block — 2,950 sq ft' },
    { id: 'agr_ramesh', q: 'q_ramesh', proj: 'proj_site1', cust: 'cust_ramesh', client: 'Ramesh & Latha', site: 'Vadasery Extension', total: 3750000, d: -100, status: 'Signed', subject: 'Construction of G+1 residence — 1,850 sq ft' },
    { id: 'agr_jose', q: 'q_jose', proj: 'proj_site2', cust: 'cust_jose', client: 'Dr. Jose Mathew', site: 'Parvathipuram Clinic', total: 6200000, d: -60, status: 'Signed', subject: 'Two-storey clinic — 2,400 sq ft' },
    { id: 'agr_kavitha', q: 'q_kavitha', proj: 'proj_site7', cust: 'cust_kavitha', client: 'Kavitha Selvaraj', site: 'Suchindram', total: 4500000, d: -7, status: 'Sent', subject: 'Construction of G+1 residence — 2,250 sq ft', stamp: true },
    { id: 'agr_beena', q: 'q_beena', proj: 'proj_site4', cust: 'cust_beena', client: 'Beena Thomas', site: 'Thuckalay', total: 890000, d: -74, status: 'Signed', subject: 'Kitchen, bathrooms and flooring renovation', freeform: true },
  ];
  agreements.forEach((a) => {
    const family = store.get('quotations', a.q)!;
    const date = at(a.d, 12);
    store.set('agreements', a.id, {
      quotationId: a.q, quotationVersionId: family.currentVersionId, customerId: a.cust, projectId: a.proj,
      status: a.status, createdAt: date, updatedAt: date,
    });
    const signed = a.status === 'Signed';
    const base: Rec = {
      agreementId: a.id, versionNumber: 1, agreementNumber: `AGR-${date}`, date,
      subject: a.subject, clientName: a.client, siteName: a.site, contractorName: COMPANY.name,
      totalValue: a.total, quotationValue: a.total, contractValueDiffersFromQuotation: false,
      termsAndConditions: TERMS,
      signatures: { clientSigned: signed, contractorSigned: true, clientSignatureDate: signed ? date + DAY : undefined, contractorSignatureDate: date },
      companySnapshot: { ...COMPANY }, language: 'en', showOwnerSignature: true,
      printOnStampPaper: !!a.stamp, isLocked: signed, createdAt: date, createdBy: OWNER_UID,
    };
    if (a.freeform) {
      const q = quotes.find((x) => x.id === a.q)!;
      const body = quotationBody(q, q.versions[q.versions.length - 1], `${a.id}_ff`);
      Object.assign(base, {
        format: 'freeform', scopeOfWork: '', paymentSchedule: body.paymentSchedule,
        freeformTitle: body.freeformTitle, freeformColumns: body.freeformColumns, freeformRows: body.freeformRows, freeformSummary: body.freeformSummary,
      });
    } else {
      Object.assign(base, {
        format: 'standard',
        scopeOfWork: specItems(quotes.find((x) => x.id === a.q)!.spec).map((it, k) => `${k + 1}. ${it.name} — ${it.description}`).join('\n'),
        paymentSchedule: a.id === 'agr_sunrise' ? sunriseSchedule : stageSchedule(a.proj, a.total),
      });
    }
    store.set('agreementVersions', `${a.id}_v1`, base);
  });
}
