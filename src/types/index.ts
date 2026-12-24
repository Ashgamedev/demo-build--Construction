export type Role = 'owner' | 'office_staff' | 'supervisor';

export interface User {
  id: string;
  email: string;
  role: Role;
  name: string;
  /** For supervisors: which Workforce record this login represents. Their
   *  advances, spending, and assigned-project visibility all key off this. */
  linkedWorkforceId?: string;
  createdAt: number;
}

/**
 * Created by an owner/office user before a supervisor's account exists, and
 * consumed the moment that email first signs in - see authStore.initialize.
 * This is what makes a new sign-in become a restricted supervisor instead of
 * a full owner, which is the default for any sign-in with no invite waiting.
 */
export interface SupervisorInvite {
  id: string; // lowercased email
  email: string;
  workforceId: string;
  workforceName: string;
  invitedBy: string;
  invitedAt: number;
  usedAt?: number;
}

/**
 * Cash handed to a supervisor to cover site expenses across whichever
 * projects they're running - deliberately NOT tied to one project, since one
 * supervisor can be juggling several at once. This is a real company outflow
 * the moment it's given (see supervisorStore.giveAdvance, which creates the
 * matching Expense) - the SupervisorSpend records below don't create a
 * second one; they just account for how this money was actually used.
 */
export interface SupervisorAdvance extends Voidable {
  id: string;
  workforceId: string;
  amount: number;
  date: number;
  notes?: string;
  /** Set once the advance's Expense record exists, linking the two. */
  expenseId?: string;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

/**
 * How a supervisor accounts for money from an advance. Project is mandatory
 * by design - this is the whole point: money handed over without a project
 * attached must come back tagged with one before it's spent.
 */
export interface SupervisorSpend {
  id: string;
  workforceId: string;
  projectId: string;
  amount: number;
  description: string;
  date: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

export type LeadStatus = 'New' | 'Contacted' | 'Follow-up' | 'Site Visit Scheduled' | 'Site Visit Completed' | 'Negotiation' | 'Won' | 'Lost' | 'On Hold';

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email?: string;
  source: string;
  workType: string;
  projectCategory: 'residential' | 'commercial';
  siteAddress: string;
  requirements: string;
  estimatedBudget?: number;
  assignedStaffId?: string;
  nextFollowUp?: number;
  notes: string;
  status: LeadStatus;
  websiteSubmissionId?: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface Customer {
  id: string;
  leadId?: string;
  name: string;
  phone: string;
  email?: string;
  billingAddress: string;
  createdAt: number;
  updatedAt: number;
}

export interface SiteVisit {
  id: string;
  leadId: string;
  date: number;
  staffId: string;
  notes: string;
  measurements: string;
  photos: string[];
  outcome: string;
  createdAt: number;
}

export interface CompanySettings {
  name: string;
  address: string;
  proprietor: string;
  mobileNumbers: string;
  /** GSTIN, printed on receipts when set. Optional: not every client is registered. */
  gstNumber?: string;
  /** Business email, printed on receipts when set. */
  email?: string;
  logoUrl?: string;
  // DEMO: the demo keeps quotations and agreements, so it keeps their settings too
  // (Alpha removed them on 16 Sep 2026 with its quotations).
  signatureUrl?: string;
  /** Names of measurement columns the owner has saved for reuse across
   *  quotations - the "keep it aside and add when needed" library. */
  savedMeasurementColumns?: string[];
  /** Whether a NEW quotation / agreement starts with the signature switched on.
   *  A quotation is sent as it stands, so it is signed by default; an agreement is
   *  usually signed in person. Either can be overridden on the document. */
  signQuotationsByDefault?: boolean;  // unset = on
  signAgreementsByDefault?: boolean;  // unset = off
}

export interface ProjectIdea {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  imageUrl?: string;
  category: 'Floor Plan' | 'Elevation' | 'Interior' | 'Exterior' | 'Reference' | 'Other';
  status: 'Pending' | 'Approved' | 'Rejected';
  createdBy: string;
  createdAt: number;
}

export interface WorkLog {
  id: string;
  text: string;
  date: number;
  createdBy: string;
  createdAt: number;
}

export interface SavedReport {
  id: string;
  title: string;
  type: 'Finance' | 'Progress';
  dateRange: string;
  data: any; // snapshot of the report data
  createdAt: number;
  createdBy: string;
}

export type ProjectStatus = 'Planning' | 'Not Started' | 'In Progress' | 'On Hold' | 'Delayed' | 'Completed' | 'Cancelled';

export interface ProjectTask {
  id: string;
  name: string;
  order: number;
  status: 'Pending' | 'In Progress' | 'Completed';
  progressPercentage: number;
  workLogs?: WorkLog[];
}

export interface ProjectStage {
  id: string;
  name: string;
  description?: string;
  order: number;
  startDate?: number; // Phase start date
  endDate?: number; // Phase end date
  tasks?: ProjectTask[];

  // Legacy fields (kept for backwards compatibility or computed state)
  status?: 'Pending' | 'In Progress' | 'Completed';
  expectedCompletion?: number;
  actualCompletion?: number;
  progressPercentage?: number;
  notes?: string;
  workLogs?: WorkLog[];
  photoUrls?: string[];
  documentIds?: string[];
  linkedContractorIds?: string[];
  linkedPaymentMilestoneId?: string;
  archivedAt?: number;
  createdBy?: string;
  updatedBy?: string;
}

export interface AgreedValueRevision {
  amount: number;
  /** Why it changed - e.g. "Added first-floor balcony slope". The first entry
   *  records the original value. */
  reason?: string;
  date: number;
  changedBy?: string;
  changedByName?: string;
}

export interface Project {
  id: string;
  customerId: string;
  leadId?: string;
  quotationVersionId?: string; // DEMO: the accepted quotation (quotations live only in the demo)
  title: string;
  type: 'Interior' | 'Exterior' | 'Complete Construction' | 'Residential' | 'Commercial' | 'Custom';
  siteAddress: string;
  scopeSummary: string;
  startDate?: number;
  expectedCompletion?: number;
  actualCompletion?: number;
  agreedValue: number;
  /** What the customer pays. When scope grows this changes, and the previous
   *  values are kept in agreedValueHistory so "what was first agreed vs now"
   *  can always be answered. */
  agreedValueHistory?: AgreedValueRevision[];
  /** The budget the owner sets aside to actually build the project. Profit is
   *  measured against this and against real spend. Owner-only figure - never
   *  shown to supervisors. */
  allocatedAmount?: number;
  status: ProjectStatus;
  progressPercentage: number;
  stages: ProjectStage[];
  assignedWorkforceIds?: string[];
  warrantyEnabled: boolean;
  warranty?: {
    title: string;
    description: string;
    startDate: number;
    expiryDate: number;
    terms: string;
    exclusions: string;
  };
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface PublicProject {
  id: string; // The website-friendly slug or ID
  internalProjectId: string;
  title: string;
  category: 'Residential' | 'Commercial' | 'Interior' | 'Exterior' | 'Custom';
  description: string;
  featuredImage: string;
  gallery: string[];
  keyHighlights: {
    duration?: string;
    area?: string;
    location?: string;
    client?: string;
  };
  isPublished: boolean;
  publishedAt: number;
  publishedBy: string;
  updatedAt: number;
}

export type WorkforceType = 'Permanent Employee' | 'Site Staff' | 'Coolie' | 'Contractor' | 'Subcontractor';

/**
 * A line of work — mason, electrician, painter, doors, windows, centring, plumbing.
 *
 * Owner-managed, NOT a fixed list in the code: every builder names these differently,
 * and the client asked to be able to add his own (25 Sep 2026). It is a proper record
 * with an id rather than text typed on each person, because the old free-text `trade`
 * box gave "Mason", "mason" and "Masson" as three different trades, which can never be
 * totalled or filtered — the whole point of the weekly report by category.
 *
 * Lives in its own collection, not under `settings/`, so the STAFF can add one while
 * working (settings are owner-only since 25 Sep).
 */
export interface WorkforceCategory {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

/** How a person's money is worked out. */
export type PayBasis =
  /** Paid for the days he works, from attendance. Coolies, and subcontractors like
   *  the painting team who are counted daily rather than given a job price. */
  | 'daily'
  /** Given an agreed amount for the whole job, paid in instalments. */
  | 'contract';

export interface Workforce {
  id: string;
  name: string;
  phone: string;
  address?: string;
  type: WorkforceType;
  /** @deprecated Free text, kept only so older people still display. New records
   *  carry `categoryId` instead — see WorkforceCategory for why. */
  trade: string;
  /** His line of work, as a link to the owner's own list. */
  categoryId?: string;
  /**
   * The head he comes with. A coolie or helper turns up under a mason or
   * subcontractor, and at the end of the week the whole team's money is handed to
   * that head — so this link is what makes a team exist, and what the settle-up
   * adds up. Empty means he stands on his own.
   */
  worksUnderId?: string;
  /** Daily from attendance, or an agreed amount for the job. Older records have
   *  neither and are treated as daily, which is what they were. */
  payBasis?: PayBasis;
  /** Only for `payBasis: 'contract'` — the agreed amount for the whole job. */
  contractAmount?: number;
  isActive: boolean;
  notes?: string;
  monthlySalary?: number; // for Permanent Employees and Site Staff
  /** The person's usual day rate. A starting figure only - the actual amount
   *  earned is recorded per day on the attendance record, since site pay
   *  genuinely varies day to day. */
  dailyWage?: number;

  // Identity
  idProofType?: 'Aadhaar' | 'PAN' | 'Voter ID' | 'Driving Licence' | 'Other';
  idProofNumber?: string;
  /** Uploaded photo of the ID document. */
  idProofUrl?: string;

  // How they get paid
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  upiId?: string;

  /** When they started with the company. */
  joinedOn?: number;

  createdAt: number;
  updatedAt: number;
}

export interface Expense extends Voidable {
  id: string;
  projectId?: string; // If null, general business expense
  /** Links back to what this expense was FOR, so a payment can be traced to its
   *  source: the vendor bill / purchase it settled, the wage payment, or the
   *  supervisor advance. Answers "why did I pay this?". Only one is set. */
  billId?: string;
  /** Set when this expense is one bill's share of a single lump payment to a
   *  shop - see VendorBill.payments[].batchId. */
  paymentBatchId?: string;
  /** The contractor payment this expense records (Deepthi's fix of 31 Oct 2026,
   *  ported 13 Nov). Voiding the expense cancels that payment and takes it off
   *  the contract's total paid. */
  contractorPaymentId?: string;
  wagePaymentId?: string;
  advanceId?: string;
  stageId?: string; // Linking to a specific project stage
  category: string;
  description: string;
  amount: number;
  date: number;
  /** What payeeId points at, so "who was this paid to" can be resolved to a real record. */
  payeeType?: 'workforce' | 'vendor' | 'other';
  payeeId?: string; // Workforce ID or Vendor ID, depending on payeeType
  payeeName: string;
  paidBy: 'Company cash' | 'Company bank' | 'Company UPI' | 'Owner personally' | 'Staff personally' | 'Contractor personally' | 'Other';
  paymentMethod: string;
  /** Typed into To Pay Back by mistake and moved here (27 Nov 2026) - the entry it came from. */
  movedFromPayBackId?: string;
  referenceNumber?: string;
  notes?: string;
  proofUrl?: string;
  isReimbursed?: boolean; // if paid by staff personally
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt: number;
  updatedBy: string;
  updatedByName?: string;
}

/**
 * A single payment can settle several things at once - part of a scheduled
 * milestone, part of a variation the customer just approved, and part on
 * account. Each of those is an allocation; the sum of allocations equals the
 * total received.
 *
 * Old payments were single-purpose and have no allocations array; they render
 * as one implicit "General collection" line so nothing existing breaks.
 */
export type PaymentPurpose =
  | 'milestone'      // Scheduled milestone tied to a stage
  | 'advance'        // Money taken before work starts
  | 'variation'      // Extra work agreed after the contract was signed
  | 'general'        // No specific purpose - on account
  | 'other';         // Free-text - forces a description

export interface PaymentAllocation {
  id: string;
  amount: number;
  purpose: PaymentPurpose;
  /** Only meaningful when purpose === 'milestone'. Refers to Project.stages[].id. */
  stageId?: string;
  /** Free text - always shown on the receipt so the customer knows what the
   *  money settles. */
  description?: string;
}

/**
 * Fields shared by every money record that can be corrected. Money is never
 * edited in place or deleted — instead the wrong entry is VOIDED (kept, with a
 * reason) and a corrected one is entered fresh. So there is always an honest
 * trail of what happened, and no silent change to a figure someone was shown.
 *
 * Voiding sets `amount` to 0 and stashes the original in `originalAmount`, so
 * every total that sums these records excludes a voided one automatically —
 * there is no summation site anywhere that has to remember to filter it out.
 */
export interface Voidable {
  voided?: boolean;
  voidReason?: string;
  voidedAt?: number;
  voidedBy?: string;
  voidedByName?: string;
  /** The amount before it was voided, kept for display only. */
  originalAmount?: number;
}

export interface CustomerPayment extends Voidable {
  id: string;
  customerId: string;
  /** LEGACY ONLY. Quotations were removed from this system on 16 Sep 2026 and
   *  nothing writes this any more. Kept optional so an older record that
   *  carries it still loads. */
  quotationId?: string;
  projectId?: string;
  stageId?: string; // Linking to a specific project stage/milestone
  amount: number;
  date: number;
  paymentMode: 'cash' | 'UPI' | 'bank transfer' | 'cheque';
  referenceNumber?: string;
  notes?: string;
  /** Detailed breakdown of what this payment settles. Sum of amounts equals
   *  the top-level amount. Absent on legacy records - callers must handle. */
  allocations?: PaymentAllocation[];
  receivedBy: string; // user ID
  receiptGenerated: boolean;
  receiptId?: string;
  /** The printed receipt number (from 19 Nov 2026; older ones read it off the receipt). */
  receiptNumber?: string;
  /** The customer bill this income was paid against (24 Dec 2026). A LINK: the bill's
   *  Raised / Part paid / Paid is worked out from it. Absent = not for a bill. */
  customerBillId?: string;
  customerBillNumber?: string;
  /** Set when the income was corrected after it was recorded (19 Nov 2026). */
  editedAt?: number;
  editedBy?: string;
  editedByName?: string;
  /** What it was before each correction, oldest first. */
  editHistory?: { at: number; by: string; byName?: string; before: { amount: number; date: number; paymentMode: string } }[];
  createdAt: number;
  createdBy: string;
}

export interface ReceiptSnapshot {
  clientName: string;
  projectName: string;
  amountReceived: number;
  paymentMode: string;
  date: number;
  /** Only on receipts issued before 19 Nov 2026 - receipts no longer show a balance. */
  remainingBalance?: number;
  /** Frozen at receipt time so a printed receipt keeps the breakdown even if
   *  the payment record is edited later (which shouldn't happen, but a snapshot
   *  is the guarantee). Each entry carries a resolved stageName rather than a
   *  raw stageId, so the printed receipt reads as words. */
  allocations?: Array<{
    amount: number;
    purpose: PaymentPurpose;
    stageName?: string;
    description?: string;
  }>;
  companySettings: CompanySettings;
}

export interface PaymentReceipt {
  id: string;
  receiptNumber: string;
  paymentId: string;
  /** LEGACY ONLY - see CustomerPayment.quotationId. */
  quotationId?: string;
  snapshot: ReceiptSnapshot; // Structured snapshot as required by prompt
  isVoided: boolean;
  voidReason?: string;
  createdAt: number;
  createdBy: string;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  name: string;
  type: string;
  size: number;
  url: string;
  category: 'site photo' | 'measurement' | 'floor plan' | 'bill' | 'expense proof' | 'payment proof' | 'progress photo' | 'completion document' | 'other';
  uploadedBy: string;
  createdAt: number;
}

export type CompensationModel = 'fixed' | 'daily' | 'sqft';

export interface ContractorAssignment {
  id: string;
  projectId: string;
  workforceId: string;
  assignedScope: string;
  agreedValue: number;
  compensationModel: CompensationModel;
  paymentMethod?: 'milestone' | 'full_job';
  status: 'active' | 'completed' | 'terminated';
  totalPaid: number;
  progressPercentage: number;
  createdAt: number;
  updatedAt: number;
}

export interface ContractorActivity {
  id: string;
  assignmentId: string;
  projectId: string;
  stageId?: string; // Linking to a specific project stage
  workforceId: string;
  date: number;
  description: string;
  progressAdded: number; // Increment to the percentage
  createdAt: number;
  createdBy: string;
}

export interface ContractorPayment {
  id: string;
  assignmentId: string;
  projectId: string;
  stageId?: string; // Linking to a specific project stage
  workforceId: string;
  amount: number;
  date: number;
  paymentMode: 'cash' | 'UPI' | 'bank transfer' | 'cheque';
  referenceNumber?: string;
  notes?: string;
  /** The Expense written with this payment, so the money shows in Finance once.
   *  Absent on payments made before 31 Oct 2026, which never reached Finance. */
  expenseId?: string;
  createdAt: number;
  createdBy: string;
}

export interface AttendanceRecord {
  id: string;
  /** A contractor on a job price (19 Nov 2026): the day records that he came, never money. */
  paidByJob?: boolean;
  /** How many men a job-price contractor brought that day. No amount attached. */
  menCount?: number;
  projectId?: string; // Optional for centralized tracking
  /**
   * The day split between sites (27 Nov 2026): each site's share of it, adding up to 1
   * - ½ + ½, ⅓ each. The pay does not change; each site is charged its part. Absent or a
   * single entry means the whole day is at `projectId`. See lib/siteParts.ts.
   */
  siteParts?: { projectId: string; share: number }[];
  date: number;
  workforceId: string;
  status: 'Present' | 'Half-day' | 'Absent';
  /** What this person actually earned on this specific day. Pre-filled from
   *  their usual rate but editable, because site pay genuinely varies. */
  wagesEarned?: number;
  /** Extra paid on top of the day's wage. Kept separate from wagesEarned so
   *  overtime stays visible rather than being buried in one merged figure. */
  overtimeAmount?: number;
  /** @deprecated Advances are WagePayment records with isAdvance set, so they
   *  reduce what the worker is owed. Kept only to read older records. */
  advanceGiven?: number;
  /**
   * The head this man turned up under ON THIS DAY. Copied from his workforce
   * record when the day is marked, and kept on the day itself: a man can move to
   * another mason next month, and last month's settle-up must still add up the
   * way it was actually paid.
   */
  headId?: string;
  /**
   * Men who came with the head and have no record of their own — "2 helpers at
   * ₹600". Only ever set on the HEAD's record for the day. They are a count and
   * a rate rather than invented people, because nobody knows their names and
   * fake workforce records would pollute every list and report for ever.
   */
  unnamedHelpers?: {
    count: number;
    /** The usual rate, used to fill in a new helper's amount. */
    rate: number;
    /**
     * What EACH of them is paid that day, when they are not all on the same
     * amount — Ramesh brings three men and they are worth ₹600, ₹500 and ₹700.
     * When this is set it is the truth and `rate` is only the default for the
     * next one. Older records have no `amounts` and are count × rate, which is
     * what they meant.
     */
    amounts?: number[];
  };
  notes?: string;
  /** The day was saved with no site and its site was chosen later, from the
   *  "Days with no site" list (27 Nov 2026) - who and when, so it can be traced. */
  siteSetLater?: boolean;
  siteSetAt?: number;
  siteSetBy?: string;
  siteSetByName?: string;
  createdAt: number;
  createdBy: string;
}

/**
 * A payment made against what a worker has earned. Deliberately NOT tied to
 * specific days: the client pays whatever amount they choose, whenever they
 * choose, and the shortfall carries forward as a running balance. Trying to
 * mark individual days "settled" cannot express a partial payment.
 */
export interface WagePayment extends Voidable {
  id: string;
  workforceId: string;
  workforceName: string;
  amount: number;
  date: number;
  /** Optional - a payment may cover work across several sites. */
  projectId?: string;
  paymentMethod: string;
  notes?: string;
  /**
   * True when this was cash handed over mid-week rather than a settle-up.
   * An advance is still money against wages already being earned, so it
   * reduces the balance exactly like any other payment - the flag only
   * changes how it's labelled, so the client can see why the amount owed at
   * week end is lower than the days worked suggest.
   */
  isAdvance?: boolean;
  /** The Expense record created alongside this, so the money appears once in finance. */
  expenseId?: string;
  /**
   * PAID THROUGH THE HEAD. The week's money for a whole team is handed to the
   * mason, but each man's days were counted on his own name — so the payment
   * carries who it covers and for how much. Each man's balance comes down by his
   * own share, while only ONE payment of real money exists.
   * (Client's own way of working, 25 Sep 2026.)
   */
  teamAllocations?: { workforceId: string; workforceName: string; amount: number }[];
  /** "To Pay Back" entries this payment cleared — the auto fares, tea, mixer
   *  rent the man had already spent. They become `status: 'paid'` in the same
   *  write, so money spent and money repaid can never disagree. */
  payBackIds?: string[];
  /** The pay-back portion of `amount`, kept so a reprinted statement still
   *  separates wages from what was being reimbursed. */
  payBackAmount?: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

/**
 * A shop or supplier the company buys from.
 *
 * Purchases previously stored the shop name as free text, so the same shop
 * could be spelled three ways and "what do we owe SRK Cements?" was
 * unanswerable. Bills now reference a vendor record instead.
 */
export interface Vendor {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  /** What they mainly supply, e.g. "Cement & steel", "Sanitary ware". */
  category?: string;
  gstNumber?: string;
  /** Default number of days before a bill from this shop falls due. */
  defaultCreditDays?: number;
  notes?: string;
  isActive: boolean;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt: number;
  updatedBy?: string;
  updatedByName?: string;
}

/**
 * A product/material the company regularly buys — a saved catalogue, NOT a
 * stock ledger. It exists only so the purchase form can type-ahead: type "ce"
 * and "Cement bag" appears. No quantities, no stock-on-hand — the client
 * explicitly did not want stock tracking (8 Sep 2026).
 */
export interface Product {
  id: string;
  name: string;
  /** The unit it's usually bought in, e.g. "bag", "tonne", "nos" — pre-fills the
   *  purchase line's unit when this product is picked. */
  unit?: string;
  /** e.g. Cement, Steel, Timber, Hardware — optional grouping. */
  category?: string;
  isActive: boolean;
  createdAt: number;
  createdBy?: string;
  createdByName?: string;
  updatedAt?: number;
}

/** A single line on a purchase, so bills record what was actually bought. */
export interface PurchaseLineItem {
  id: string;
  /**
   * The product this line is. Set when the item is picked from (or added to) the
   * Products list, from 13 Nov 2026 - it is what lets a site add up "how much
   * cement came here" without trusting spelling. Older lines carry only
   * `description` and are matched by name (lib/siteMaterials.ts).
   */
  productId?: string;
  description: string;
  quantity: number;
  unit?: string; // bags, tonnes, sq.ft, nos
  rate: number;
  amount: number;
}

export interface VendorBill {
  id: string;
  /** Link to the vendor master. Older records may only have vendorName. */
  vendorId?: string;
  vendorName: string;
  description: string;
  lineItems?: PurchaseLineItem[];
  amount: number;
  date: number;
  dueDate?: number;
  status: 'Unpaid' | 'Partial' | 'Paid';
  paidAmount: number;
  payments: {
    id: string;
    amount: number;
    date: number;
    paymentMode: string;
    referenceNumber?: string;
    recordedBy?: string;
    recordedByName?: string;
    /**
     * The ONE handover this line belonged to. The owner gives a shop three lakhs
     * against five bills; that is one real movement of money, split across the
     * bills it settles so each site keeps its own cost. This id puts it back
     * together on screen. Absent on payments made before this existed, which
     * simply stand on their own. (Ashwath, 30 Sep 2026.)
     */
    batchId?: string;
  }[];
  projectId?: string;
  /** Who physically made the purchase, for site accountability. */
  purchasedById?: string;
  purchasedByName?: string;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt: number;
  updatedBy?: string;
  updatedByName?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'Payment Due' | 'Work Pending' | 'Milestone Completed' | 'System';
  isRead: boolean;
  relatedEntityId?: string;
  dueDate?: number;
  createdAt: number;
}

/**
 * MONEY A WORKER SPENT FOR US THAT WE OWE HIM BACK.
 *
 * The client's own words (25 Sep 2026): a mason pays the auto up-and-down for
 * his men, buys tea and buns, hires a mixer, sometimes buys a bit of material —
 * and at the end of the week he is paid his wages PLUS all of that.
 *
 * Why this is not an Expense: an expense is money that has already left the
 * business. This has not left yet. It is a debt to a man, created on the day he
 * spent it, and cleared on the day he is paid. Recording it as an expense would
 * count money out that is still in the owner's pocket.
 *
 * So the day and the cash are deliberately separated (Ashwath's decision, 25 Sep):
 *   - `date`   the day it HAPPENED — this is what the site's cost for that day uses
 *   - `status` 'owed' until the settle-up, then 'paid'
 *   - `paidByPaymentId` the one wage payment that cleared it, so one real payment
 *     produces exactly one record of money leaving.
 *
 * `reason` is FREE TEXT on purpose. The client asked for it plainly: the real
 * reasons are endless and a dropdown would force the staff to file "mixer rent"
 * under "Other" and lose it.
 */
export interface PayBack extends Voidable {
  id: string;
  /** The man it is owed to — usually the team head who paid out of his pocket. */
  workforceId: string;
  /** His name as it was when recorded, so an old record still reads correctly. */
  workforceName: string;
  /** Which site it was for. Blank only for a general company cost. */
  projectId?: string;
  projectName?: string;
  /** THE DAY IT HAPPENED, not the day it is paid. */
  date: number;
  amount: number;
  /** What it was for, in the staff's own words: "auto up-down for 3 men". */
  reason: string;
  status: 'owed' | 'paid';
  /** The wage payment that cleared it. Set only when status is 'paid'. */
  paidByPaymentId?: string;
  /** It was a company expense typed in here by mistake: the expense it became (27 Nov 2026). */
  movedToExpenseId?: string;
  paidOn?: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt?: number;
  updatedBy?: string;
}

/**
 * MATERIAL SENT BACK TO THE SHOP.
 *
 * Extra cement, the wrong tiles, a damaged sheet — it goes back, and what
 * happens to the money depends on whether the bill was paid (Ashwath, 25 Sep
 * 2026, "depends — both happen"):
 *
 *   - bill NOT fully paid  -> `reduceBill`: what is owed to the shop comes down.
 *   - bill ALREADY paid    -> `shopCredit`: the shop holds it against the next
 *                             purchase, and it shows as a running credit balance.
 *
 * Either way the SITE's material cost is corrected, dated the day of the return.
 * `reason` is free text because the real reasons vary: damaged, extra, wrong item.
 */
export interface MaterialReturn extends Voidable {
  id: string;
  billId?: string;
  vendorId?: string;
  vendorName: string;
  projectId?: string;
  projectName?: string;
  /** The day the material actually went back. */
  date: number;
  amount: number;
  /**
   * WHAT went back and how much of it, when the staff said so (from 13 Nov 2026).
   * The money above corrects the bill; this corrects the site's stock, so the
   * returned bags are not counted as "used". Optional - a return can still be
   * recorded as money alone.
   */
  productId?: string;
  productName?: string;
  quantity?: number;
  unit?: string;
  reason: string;
  settlement: 'reduceBill' | 'shopCredit';
  /** For a shop credit: how much of it is still unused. */
  creditRemaining?: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt?: number;
  updatedBy?: string;
}

/**
 * MATERIAL MOVED from one place to another - site to site, site to the company
 * store, store to a site (`'__store__'`, see lib/siteMaterials.ts).
 *
 * The cost travels with it: `amount` is quantity x the average rate it was bought
 * at where it came from, FIXED on the day of the move, so the site that actually
 * uses the material carries its cost and an old move never changes value because
 * a later purchase moved the average.
 */
export interface MaterialTransfer extends Voidable {
  id: string;
  productId: string;
  productName: string;
  unit?: string;
  /** A project id, or '__store__'. */
  fromSite: string;
  toSite: string;
  quantity: number;
  /** Rupees per unit at the place it left, on the day it left. */
  rate: number;
  amount: number;
  date: number;
  note?: string;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

/**
 * "This much is left" - somebody looked. The system works out what was used from
 * it; nobody types daily usage (Ashwath, 13 Nov 2026). The newest count per
 * material per place is the one that stands; older ones are history.
 */
export interface MaterialCount extends Voidable {
  id: string;
  /** A project id, or '__store__'. */
  projectId: string;
  productId: string;
  productName: string;
  unit?: string;
  quantityLeft: number;
  date: number;
  note?: string;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}

/** Shop credit spent against a later purchase, so a credit cannot be used twice. */
export interface CreditUse {
  id: string;
  returnId: string;
  billId: string;
  vendorId?: string;
  amount: number;
  date: number;
  createdAt: number;
  createdBy: string;
}

// ---------------------------------------------------------------------------
// DEMO ONLY: quotations and agreements (the sales demo keeps Deepthi Construction's
// quotation and agreement modules; no builder client on the Alpha line has them).
// Copied from the demo's own types on 29 Nov 2026 when the shared screens moved to
// Alpha Engineering's newest version.
// ---------------------------------------------------------------------------

export type QuotationType = 'labour' | 'full_spec' | 'measurement' | 'freeform';


export interface FreeformColumn {
  id: string;
  name: string;
  align?: 'left' | 'right';
  /** How much of the table's width this column takes, as a percentage.
   *  Left unset the column sizes itself - a serial-number column has no reason
   *  to be as wide as a date. Set on even one column and the sizing switches
   *  from automatic to what the owner asked for; see src/lib/freeformTable.ts. */
  width?: number;
}


export interface FreeformRow {
  id: string;
  cells: Record<string, string>;
}


export interface PaymentScheduleLine {
  id: string;
  description: string;
  percentage: number;
  amount: number;
}

export interface LabourQuotationItem {
  id: string;
  floor: string; // e.g. "Ground Floor", "First Floor"
  ratePerSqft: number;
}

export interface LabourScopeItem {
  id: string;
  description: string;
  measurement?: string;
  order: number;
}


export interface FullSpecItem {
  id: string;
  name: string; // e.g. "RCC FOOTING"
  description: string;
  mixRatio?: string; // e.g. "1:1.5:3"
  brandOptions?: string;
  maxRateCap?: number; // e.g. max 60/- per sq.ft
  order: number;
}


export interface MeasurementDimension {
  id: string;
  description: string; // e.g., "F2", "Column C1"
  length: string; // string to hold feet/inches like 6'-6"
  width: string;
  height: string;
  nos: number; // repeat count
  quantity: number; // calculated cft/sft
  /** Values for any user-defined extra columns, keyed by MeasurementColumn.id.
   *  Free text - these columns are for reference and do not feed the quantity
   *  calculation. Absent on rows created before custom columns existed. */
  customValues?: Record<string, string>;
}


export interface MeasurementColumn {
  id: string;
  name: string;
}

export interface MeasurementItem {
  id: string;
  description: string; // e.g. "Column Footing first step"
  dimensions: MeasurementDimension[];
  totalQuantity: number;
  unitRate: number;
  amount: number;
  order: number;
}

export interface MeasurementGroup {
  id: string;
  name: string; // e.g. "At site" or "Ground Floor"
  items: MeasurementItem[];
  order: number;
}

export interface Quotation {
  id: string; // family id
  currentVersionId: string;
  customerId: string;
  leadId?: string;
  /** The project (site) this quotation is for - a LINK, not the typed site name.
   *  Empty while it is still a pre-sale quotation with no project yet. */
  projectId?: string;
  status: 'Draft' | 'Sent' | 'Negotiation' | 'Accepted' | 'Rejected' | 'Expired';
  createdAt: number;
  updatedAt: number;
  // A summary of the current version, kept on the family so the quotation pages
  // can group by customer > project > type without reading every version.
  // Quotations saved before 22 Oct 2026 do not have these; the pages fall back
  // to reading the version (src/lib/quotationTree.ts).
  type?: QuotationType;
  quotationNumber?: string;
  clientName?: string;
  siteName?: string;
  subject?: string;
  versionCount?: number;
}

export interface QuotationVersion {
  id: string;
  familyId: string;
  versionNumber: number;
  quotationNumber: string;
  date: number;
  type: QuotationType;
  
  // Shared fields
  subject: string;
  clientName: string;
  contractorName?: string; // added for Type B (can be used in others if needed)
  siteName: string;
  notes: string;
  validityText: string;
  exclusions: string;
  paymentTerms: string;
  
  // Type A: Labour Quotation data
  labourItems?: LabourQuotationItem[];
  labourScope?: LabourScopeItem[];
  
  // Type B: Full Spec data
  fullSpecRate?: number; // single all-inclusive rate
  fullSpecItems?: FullSpecItem[];
  
  // Type C: Measurement Bill data
  measurementGroups?: MeasurementGroup[];
  /** Extra user-defined columns shown on every dimension row of this
   *  measurement quotation, after the fixed L/W/H/Nos columns. */
  measurementColumns?: MeasurementColumn[];

  // Type D: Free-form / Letter-pad data. A fully user-defined table (the owner
  // names the columns and fills the rows), an optional payment schedule, and a
  // free summary line - reproducing the quotations he writes by hand.
  freeformTitle?: string;        // heading above the table, e.g. "Statement of Specification"
  freeformColumns?: FreeformColumn[];
  freeformRows?: FreeformRow[];
  freeformSummary?: string;      // e.g. "Quotation Value : 550/- x 3,783.625 sft = 20,95,500"
  paymentSchedule?: PaymentScheduleLine[];
  
  // Immutable snapshot of letterhead
  companySnapshot: CompanySettings;
  
  // Translation support
  language?: 'en' | 'ta';
  tamilTranslations?: {
    subject?: string;
    notes?: string;
    validityText?: string;
    exclusions?: string;
    paymentTerms?: string;
    labourScope?: Record<string, string>; // mapping id -> translated description
    fullSpecItems?: Record<string, { name?: string; description?: string }>;
    measurementGroups?: Record<string, { name?: string; items?: Record<string, string> }>;
  };
  
  showOwnerSignature?: boolean;
  
  isLocked: boolean;
  createdAt: number;
  createdBy: string;
}

export interface Agreement {
  id: string;
  quotationId: string;
  quotationVersionId: string;
  customerId: string;
  projectId?: string; // If linked to a project
  status: 'Draft' | 'Sent' | 'Signed' | 'Cancelled';
  createdAt: number;
  updatedAt: number;
}

export interface AgreementVersion {
  id: string;
  agreementId: string;
  versionNumber: number;
  agreementNumber: string;
  date: number;
  
  // Copied from quotation
  subject: string;
  clientName: string;
  siteName: string;
  contractorName?: string;
  
  // Contract value — single source of truth
  totalValue: number; // The confirmed contract value used for this agreement
  quotationValue?: number; // Original quotation value for audit trail
  contractValueDiffersFromQuotation?: boolean;
  
  paymentSchedule: {
    id: string;
    description: string;
    percentage: number;
    amount: number;
    dueDate?: number;
    notes?: string;
    linkedStageId?: string;
  }[];
  
  termsAndConditions: string;
  scopeOfWork: string; // Compiled from the quotation items
  
  signatures: {
    clientSigned: boolean;
    contractorSigned: boolean;
    clientSignatureDate?: number;
    contractorSignatureDate?: number;
  };
  
  companySnapshot: CompanySettings;
  
  // Translation
  language?: 'en' | 'ta';
  tamilTranslations?: {
    subject?: string;
    termsAndConditions?: string;
    scopeOfWork?: string;
    paymentSchedule?: Record<string, string>; // mapping id -> translated description
  };
  
  showOwnerSignature?: boolean;

  /** Scanned image or PDF of the physical Rs. 100 non-judicial stamp paper the
   *  agreement will be printed on. Kept as an attachment for the record. */
  stampPaperUrl?: string;
  stampPaperFileName?: string;
  stampPaperUploadedAt?: number;

  /** When true, the generated PDF is laid out to be printed onto a real
   *  stamp paper: the top of page one is left blank for the pre-printed stamp
   *  header, and the Deepthi letterhead is suppressed. */
  printOnStampPaper?: boolean;

  /** 'standard' (default) is the structured agreement built from a quotation.
   *  'freeform' is the letter-pad agreement: a user-defined table plus the
   *  payment schedule, written freely rather than compiled from a quotation. */
  format?: 'standard' | 'freeform';
  // Free-form (letter-pad) agreement data - only used when format === 'freeform'.
  freeformTitle?: string;
  freeformColumns?: FreeformColumn[];
  freeformRows?: FreeformRow[];
  freeformSummary?: string;

  // Override tracking (for locking with schedule mismatch)
  overrideReason?: string;
  overrideBy?: string;
  overrideAt?: number;
  
  isLocked: boolean;
  createdAt: number;
  createdBy: string;
}

// ---- Bills to the customer (24 Dec 2026, BILLING-PLAN.md) ------------------------
// Rules in lib/customerBill.ts. NOT the same thing as VendorBill (a shop's bill to us).

export type CustomerBillGst = 'none' | 'included' | 'onTop';

export interface CustomerBillLine {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface CustomerBillTotals {
  linesTotal: number;
  /** The value GST is worked on (the lines, less the GST inside them when it is included). */
  taxable: number;
  gst: number;
  roundOff: number;
  total: number;
}

/** Where a bill was started from - links, never typed names. */
export interface CustomerBillSource {
  kind: 'quotation' | 'stage' | 'blank';
  quotationId?: string;
  quotationVersionId?: string;
  quotationNumber?: string;
  agreementId?: string;
  /** The line of the agreement's payment schedule. */
  scheduleLineId?: string;
  /** The project stage that schedule line is tied to. */
  stageId?: string;
}

export interface CustomerBill {
  id: string;
  /** Stays the same through every version: "TB/B/26-27/0003". */
  number: string;
  series: 'B' | 'T';
  customerId: string;
  projectId: string;
  source: CustomerBillSource;
  // The current version's own words and figures, so a list needs one read.
  currentVersion: number;
  title: string;
  date: number;
  gstMode: CustomerBillGst;
  total: number;
  cancelled?: boolean;
  cancelReason?: string;
  cancelledAt?: number;
  cancelledByName?: string;
  /** Moved by every payment on the bill, so a cancel or a change made at the same moment
   *  on another phone is refused instead of missing the money. */
  lastPaymentAt?: number;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
  updatedAt: number;
}

/** customerBills/{id}/versions/{n} - frozen: an old version always prints as it did. */
export interface CustomerBillVersion extends CustomerBillTotals {
  id: string;
  version: number;
  title: string;
  date: number;
  lines: CustomerBillLine[];
  gstMode: CustomerBillGst;
  gstRate: number;
  notes: string;
  /** Why it was changed (version 2 on). */
  reason?: string;
  customer: { name: string; phone: string; address: string };
  site: { title: string; address: string };
  company: CompanySettings;
  createdAt: number;
  createdBy: string;
  createdByName?: string;
}
