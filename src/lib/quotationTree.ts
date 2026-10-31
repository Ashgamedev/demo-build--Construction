/**
 * How the Quotations pages are organised (22 Oct 2026, Ashwath):
 *
 *   customer  >  project  >  type of quotation  >  the quotation and its versions
 *
 * so the owner never faces every quotation for every customer on one page.
 * This file is the grouping only - no screens - so the same rules are used on
 * every level and the counts on one level always match the next.
 *
 * Nothing may drop out of the tree (CLAUDE.md rule 2). A quotation with no
 * customer, a customer that was deleted, no project, or a project that was
 * deleted lands in a "Not linked" group on that level instead of vanishing.
 */
import type { Customer, Project, Quotation, QuotationType, QuotationVersion } from '../types';

/** The route segment for "not linked to a customer / project". */
export const NONE = 'none';

export const QUOTATION_TYPES: QuotationType[] = ['labour', 'full_spec', 'measurement', 'freeform'];

export const TYPE_LABEL: Record<QuotationType, string> = {
  labour: 'Labour quotation',
  full_spec: 'Full specification',
  measurement: 'Measurement bill',
  freeform: 'Letter-pad',
};

/** For counts: "2 labour", "1 measurement bill". */
export const TYPE_COUNT: Record<QuotationType, [string, string]> = {
  labour: ['labour', 'labour'],
  full_spec: ['full specification', 'full specifications'],
  measurement: ['measurement bill', 'measurement bills'],
  freeform: ['letter-pad', 'letter-pads'],
};

export const TYPE_HINT: Record<QuotationType, string> = {
  labour: 'Type A - labour rates per item',
  full_spec: 'Type B - one all-in rate with the specification',
  measurement: 'Type C - quantities from measurements',
  freeform: 'Type D - your own columns, like the hand-written ones',
};

/** One quotation, summarised for the lists. */
export interface QuoteRow {
  family: Quotation;
  /** undefined only while an old quotation's version is still being read */
  type?: QuotationType;
  quotationNumber: string;
  clientName: string;
  siteName: string;
  subject: string;
  versionCount: number;
  updatedAt: Date | null;
  customerKey: string; // a customer id, or NONE
  projectKey: string;  // a project id, or NONE
}

/** updatedAt is a number on most records but a Firestore Timestamp on ones the
 *  server stamped - read either (checklist F6: never compare the two raw). */
export function toDateValue(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return new Date(v);
  const t = v as { toDate?: () => Date; seconds?: number };
  if (t?.toDate) return t.toDate();
  if (typeof t?.seconds === 'number') return new Date(t.seconds * 1000);
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Quotations saved before 22 Oct 2026 carry their type, number and names only
 * on the version, not the family - those need their versions read first.
 */
export function needsVersions(q: Quotation): boolean {
  return !q.type;
}

export function summarise(
  q: Quotation,
  versions: QuotationVersion[] | undefined,
  customerIds: Set<string>,
  projectIds: Set<string>,
): QuoteRow {
  const current = versions?.find(v => v.id === q.currentVersionId) || versions?.[0];
  return {
    family: q,
    type: q.type || current?.type,
    quotationNumber: q.quotationNumber || current?.quotationNumber || '',
    clientName: q.clientName ?? current?.clientName ?? '',
    siteName: q.siteName ?? current?.siteName ?? '',
    subject: q.subject ?? current?.subject ?? '',
    versionCount: q.versionCount || versions?.length || 1,
    updatedAt: toDateValue(q.updatedAt) || toDateValue(q.createdAt),
    customerKey: q.customerId && customerIds.has(q.customerId) ? q.customerId : NONE,
    projectKey: q.projectId && projectIds.has(q.projectId) ? q.projectId : NONE,
  };
}

export function buildRows(
  quotations: Quotation[],
  versions: Record<string, QuotationVersion[]>,
  customers: Customer[],
  projects: Project[],
): QuoteRow[] {
  const customerIds = new Set(customers.map(c => c.id));
  const projectIds = new Set(projects.map(p => p.id));
  return quotations
    .map(q => summarise(q, versions[q.id], customerIds, projectIds))
    .sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
}

/** Group rows by a key, keeping the newest-first order inside each group. */
export function groupBy(rows: QuoteRow[], key: (r: QuoteRow) => string): Map<string, QuoteRow[]> {
  const out = new Map<string, QuoteRow[]>();
  for (const r of rows) {
    const k = key(r);
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(r);
  }
  return out;
}

const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Old quotations only have the site typed as text. If that text matches one of
 * this customer's projects, SUGGEST the link - never make it silently, because
 * a typed name is a guess (CLAUDE.md rule 5).
 */
export function suggestProject(row: QuoteRow, projects: Project[]): Project | undefined {
  if (row.projectKey !== NONE) return undefined;
  const site = norm(row.siteName);
  if (!site) return undefined;
  const own = projects.filter(p => !row.family.customerId || p.customerId === row.family.customerId);
  return own.find(p => norm(p.title) === site);
}

export function quotationPath(customerKey: string, projectKey?: string, type?: QuotationType): string {
  let p = `/quotations/customer/${customerKey}`;
  if (projectKey) p += `/project/${projectKey}`;
  if (projectKey && type) p += `/type/${type}`;
  return p;
}
