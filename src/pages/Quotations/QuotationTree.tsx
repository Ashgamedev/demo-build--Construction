/**
 * The Quotations section, in layers (22 Oct 2026, Ashwath's design):
 *
 *   /quotations                                         every customer who has quotations
 *   /quotations/customer/:c                             that customer's projects
 *   /quotations/customer/:c/project/:p                  the kinds of quotation on that project
 *   /quotations/customer/:c/project/:p/type/:t          each quotation of that kind + its versions
 *
 * `none` stands in for "not linked to a customer / project", so a quotation
 * saved without one is still reachable (src/lib/quotationTree.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageTitle } from '../../ui';
import { format } from 'date-fns';
import {
  AlertTriangle, ChevronRight, FileText, FolderOpen, Layers, Plus, Search, Trash2, User,
} from 'lucide-react';
import { useQuotationStore } from '../../store/quotationStore';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import type { QuotationType } from '../../types';
import {
  NONE, QUOTATION_TYPES, TYPE_COUNT, TYPE_HINT, TYPE_LABEL, buildRows, groupBy, needsVersions,
  quotationPath, suggestProject, toDateValue, type QuoteRow,
} from '../../lib/quotationTree';

const day = (d: Date | null) => (d ? format(d, 'd MMM yyyy') : '-');
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Everything the four levels need, subscribed once per screen. */
function useQuotationTree() {
  const { quotations, versions, loading, error, subscribeQuotations, fetchVersions } = useQuotationStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { projects, subscribeProjects } = useProjectStore();

  useEffect(() => {
    const u1 = subscribeQuotations();
    const u2 = subscribeCustomers();
    const u3 = subscribeProjects();
    return () => { u1(); u2(); u3(); };
  }, [subscribeQuotations, subscribeCustomers, subscribeProjects]);

  // Only quotations saved before the layers existed need their version read to
  // know their type; new ones carry it on the quotation itself.
  useEffect(() => {
    quotations.forEach(q => {
      if (needsVersions(q) && !versions[q.id]) fetchVersions(q.id);
    });
  }, [quotations, versions, fetchVersions]);

  const rows = useMemo(
    () => buildRows(quotations, versions, customers, projects),
    [quotations, versions, customers, projects],
  );
  return { rows, customers, projects, loading, error };
}

function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="flex flex-wrap items-center gap-1 text-sm text-gray-500" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1 min-w-0">
          {i > 0 && <ChevronRight className="w-4 h-4 shrink-0 text-gray-400" />}
          {it.to ? (
            <Link to={it.to} className="text-blue-600 hover:underline truncate">{it.label}</Link>
          ) : (
            <span className="text-gray-900 font-medium truncate">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function LoadState({ loading, error, empty, children }: { loading: boolean; error: string | null; empty: boolean; children: React.ReactNode }) {
  if (error && empty) return <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 break-words">Could not load the quotations: {error}</div>;
  if (loading && empty) return <div className="text-gray-500 p-4">Loading...</div>;
  return <>{children}</>;
}

/** A tappable card that leads one level down. */
function LevelCard({ to, icon, title, sub, meta, muted, warn }: {
  to: string; icon: React.ReactNode; title: string; sub?: string; meta?: string; muted?: boolean; warn?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`group flex items-center gap-3 rounded-lg border p-4 transition-colors ${
        warn ? 'bg-amber-50 border-amber-200 hover:border-amber-400'
        : muted ? 'bg-gray-50 border-dashed border-gray-300 hover:border-gray-400'
        : 'bg-white border-gray-200 shadow-sm hover:border-blue-400'
      }`}
    >
      <div className={`shrink-0 rounded-md p-2 ${warn ? 'bg-amber-100 text-amber-700' : muted ? 'bg-gray-100 text-gray-400' : 'bg-blue-50 text-blue-600'}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <div className={`font-semibold truncate ${muted ? 'text-gray-500' : 'text-gray-900'}`}>{title}</div>
        {sub && <div className="text-sm text-gray-500 truncate">{sub}</div>}
        {meta && <div className="text-xs text-gray-400 mt-0.5">{meta}</div>}
      </div>
      <ChevronRight className="w-5 h-5 shrink-0 text-gray-300 group-hover:text-blue-500" />
    </Link>
  );
}

function NewButton({ to, label = 'New Quotation' }: { to: string; label?: string }) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(to)}
      className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 flex items-center justify-center shrink-0"
    >
      <Plus className="w-5 h-5 mr-2" /> {label}
    </button>
  );
}

function newQuotationPath(customerKey?: string, projectKey?: string, type?: QuotationType) {
  const p = new URLSearchParams();
  if (customerKey && customerKey !== NONE) p.set('customerId', customerKey);
  if (projectKey && projectKey !== NONE) p.set('projectId', projectKey);
  if (type) p.set('type', type);
  const qs = p.toString();
  return `/quotations/new${qs ? '?' + qs : ''}`;
}

/** "2 labour · 1 measurement bill" - and "1 being read" for an old one whose
 *  type is still loading, so the count never looks short. */
function typeSummary(rows: QuoteRow[]) {
  const by = groupBy(rows, r => r.type || '');
  const parts = QUOTATION_TYPES.filter(t => by.has(t)).map(t => {
    const n = by.get(t)!.length;
    return `${n} ${TYPE_COUNT[t][n === 1 ? 0 : 1]}`;
  });
  if (by.has('')) parts.push(`${by.get('')!.length} being read`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Level 1 - customers
// ---------------------------------------------------------------------------
const FIRST_CUSTOMERS = 24;

export function QuotationHome() {
  const { rows, customers, loading, error } = useQuotationTree();
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false);

  const byCustomer = useMemo(() => groupBy(rows, r => r.customerKey), [rows]);
  const needle = q.trim().toLowerCase();

  const customerCards = useMemo(() => {
    const list = customers
      .filter(c => byCustomer.has(c.id))
      .map(c => ({ c, rows: byCustomer.get(c.id)! }))
      .sort((a, b) => (b.rows[0].updatedAt?.getTime() || 0) - (a.rows[0].updatedAt?.getTime() || 0));
    if (!needle) return list;
    return list.filter(({ c }) => `${c.name} ${c.phone || ''}`.toLowerCase().includes(needle));
  }, [customers, byCustomer, needle]);

  // A search can also be a quotation number, a site or a subject - those go
  // straight to the quotation, skipping the levels in between.
  const quotationHits = useMemo(() => {
    if (needle.length < 2) return [];
    return rows.filter(r => `${r.quotationNumber} ${r.siteName} ${r.subject} ${r.clientName}`.toLowerCase().includes(needle)).slice(0, 8);
  }, [rows, needle]);

  const unlinked = byCustomer.get(NONE) || [];
  const shown = showAll || needle ? customerCards : customerCards.slice(0, FIRST_CUSTOMERS);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <PageTitle title="Quotations" />
          <p className="text-sm text-gray-500">Pick a customer to see his projects and every quotation made for him.</p>
        </div>
        <NewButton to="/quotations/new" />
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search a customer, phone, quotation number or site"
          className="w-full border border-gray-300 rounded-md pl-9 pr-3 py-2"
        />
      </div>

      <LoadState loading={loading} error={error} empty={rows.length === 0}>
        {rows.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-500">No quotations yet. Create one to get started.</div>
        ) : (
          <>
            {quotationHits.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Matching quotations</h2>
                <div className="bg-white rounded-lg border border-gray-200 divide-y">
                  {quotationHits.map(r => (
                    <Link key={r.family.id} to={r.type ? quotationPath(r.customerKey, r.projectKey, r.type) : quotationPath(r.customerKey)}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50">
                      <div className="min-w-0">
                        <div className="font-medium text-blue-600">{r.quotationNumber || 'Quotation'}</div>
                        <div className="text-sm text-gray-500 truncate">{[r.clientName, r.siteName, r.type && TYPE_LABEL[r.type]].filter(Boolean).join(' · ')}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Customers</h2>
              {customerCards.length === 0 && !unlinked.length ? (
                <p className="text-gray-500">No customer matches "{q}".</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {shown.map(({ c, rows: cr }) => {
                    const projectCount = new Set(cr.filter(r => r.projectKey !== NONE).map(r => r.projectKey)).size;
                    return (
                      <LevelCard
                        key={c.id}
                        to={quotationPath(c.id)}
                        icon={<User className="w-5 h-5" />}
                        title={c.name}
                        sub={[plural(cr.length, 'quotation'), projectCount ? plural(projectCount, 'project') : ''].filter(Boolean).join(' · ')}
                        meta={`Last change ${day(cr[0].updatedAt)}${c.phone ? ' · ' + c.phone : ''}`}
                      />
                    );
                  })}
                  {unlinked.length > 0 && !needle && (
                    <LevelCard
                      to={quotationPath(NONE)}
                      warn
                      icon={<AlertTriangle className="w-5 h-5" />}
                      title="Not linked to a customer"
                      sub={plural(unlinked.length, 'quotation')}
                      meta="Saved without choosing a customer"
                    />
                  )}
                </div>
              )}
              {!showAll && !needle && customerCards.length > FIRST_CUSTOMERS && (
                <button onClick={() => setShowAll(true)} className="text-blue-600 hover:underline text-sm">
                  Show all {customerCards.length} customers
                </button>
              )}
            </section>
          </>
        )}
      </LoadState>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Level 2 - one customer's projects
// ---------------------------------------------------------------------------
export function CustomerQuotations() {
  const { customerId = NONE } = useParams();
  const { rows, customers, projects, loading, error } = useQuotationTree();
  const customer = customers.find(c => c.id === customerId);
  const mine = useMemo(() => rows.filter(r => r.customerKey === customerId), [rows, customerId]);
  const byProject = useMemo(() => groupBy(mine, r => r.projectKey), [mine]);

  // Projects that have quotations first (newest change first), then this
  // customer's other projects, so he can start one for them from here.
  const withQuotes = [...byProject.keys()].filter(k => k !== NONE)
    .map(k => projects.find(p => p.id === k)!).filter(Boolean);
  const withoutQuotes = customerId === NONE ? [] :
    projects.filter(p => p.customerId === customerId && !byProject.has(p.id));
  const unlinked = byProject.get(NONE) || [];
  const name = customerId === NONE ? 'Not linked to a customer' : customer?.name || 'Customer';

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Quotations', to: '/quotations' }, { label: name }]} />
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <PageTitle title={name} subtitle="Quotations" backTo="/quotations" />
          <p className="text-sm text-gray-500">
            {plural(mine.length, 'quotation')} in all
            {customer && <> · <Link to={`/customers/${customer.id}`} className="text-blue-600 hover:underline">customer page</Link></>}
          </p>
        </div>
        <NewButton to={newQuotationPath(customerId)} label={customer ? `New quotation for ${customer.name}` : 'New Quotation'} />
      </div>

      {customerId === NONE && (
        <p className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          These were saved without choosing a customer, so they appear on nobody's page. Open one and pick the customer in the <strong>Client</strong> box to move it there.
        </p>
      )}

      <LoadState loading={loading} error={error} empty={rows.length === 0}>
        {mine.length === 0 && withoutQuotes.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-500">No quotations for this customer yet.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {withQuotes.map(p => {
              const pr = byProject.get(p.id)!;
              return (
                <LevelCard key={p.id} to={quotationPath(customerId, p.id)} icon={<FolderOpen className="w-5 h-5" />}
                  title={p.title} sub={typeSummary(pr) || plural(pr.length, 'quotation')}
                  meta={`${plural(pr.length, 'quotation')} · last change ${day(pr[0].updatedAt)}`} />
              );
            })}
            {unlinked.length > 0 && (
              <LevelCard to={quotationPath(customerId, NONE)} warn={customerId !== NONE} icon={<FileText className="w-5 h-5" />}
                title="Not linked to a project yet" sub={typeSummary(unlinked) || plural(unlinked.length, 'quotation')}
                meta={`${plural(unlinked.length, 'quotation')} · made before a project was set up, or saved without one`} />
            )}
            {withoutQuotes.map(p => (
              <LevelCard key={p.id} to={newQuotationPath(customerId, p.id)} muted icon={<Plus className="w-5 h-5" />}
                title={p.title} sub="No quotations yet" meta="Tap to start one" />
            ))}
          </div>
        )}
      </LoadState>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Level 3 - the kinds of quotation on one project
// ---------------------------------------------------------------------------
export function ProjectQuotations() {
  const { customerId = NONE, projectId = NONE } = useParams();
  const { rows, customers, projects, loading, error } = useQuotationTree();
  const { linkProject } = useQuotationStore();
  const customer = customers.find(c => c.id === customerId);
  const project = projects.find(p => p.id === projectId);
  const here = useMemo(() => rows.filter(r => r.customerKey === customerId && r.projectKey === projectId), [rows, customerId, projectId]);
  const byType = useMemo(() => groupBy(here, r => r.type || ''), [here]);
  const pending = byType.get('') || []; // old ones whose version is still loading

  const customerName = customerId === NONE ? 'Not linked to a customer' : customer?.name || 'Customer';
  const projectName = projectId === NONE ? 'Not linked to a project' : project?.title || 'Project';

  // In the "not linked" group, offer the link where the typed site name matches.
  const suggestions = projectId === NONE
    ? here.map(r => ({ r, p: suggestProject(r, projects) })).filter(x => x.p)
    : [];
  const [linkError, setLinkError] = useState('');

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: 'Quotations', to: '/quotations' },
        { label: customerName, to: quotationPath(customerId) },
        { label: projectName },
      ]} />
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <PageTitle title={projectName} subtitle={customerName} backTo={quotationPath(customerId)} />
          <p className="text-sm text-gray-500">
            {customerName} · {plural(here.length, 'quotation')}
            {project && <> · <Link to={`/projects/${project.id}`} className="text-blue-600 hover:underline">project page</Link></>}
          </p>
        </div>
        <NewButton to={newQuotationPath(customerId, projectId)} />
      </div>

      {suggestions.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-2">
          <p className="text-sm text-blue-900 font-medium">These look like they belong to a project - the site name typed on them matches. Link them?</p>
          {suggestions.map(({ r, p }) => (
            <div key={r.family.id} className="flex flex-wrap items-center justify-between gap-2 bg-white rounded border border-blue-100 px-3 py-2">
              <span className="text-sm"><strong>{r.quotationNumber || 'Quotation'}</strong> says "{r.siteName}"</span>
              <button
                onClick={async () => {
                  setLinkError('');
                  try { await linkProject(r.family.id, p!.id, r.family.customerId ? undefined : p!.customerId); }
                  catch (e: any) { setLinkError(`Could not link ${r.quotationNumber}: ${e?.message || e}`); }
                }}
                className="text-sm bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
              >
                Link to {p!.title}
              </button>
            </div>
          ))}
          {linkError && <p className="text-sm text-red-700 break-words">{linkError}</p>}
        </div>
      )}

      <LoadState loading={loading} error={error} empty={rows.length === 0}>
        <div className="grid gap-3 sm:grid-cols-2">
          {QUOTATION_TYPES.map(t => {
            const tr = byType.get(t) || [];
            if (tr.length === 0) {
              return (
                <LevelCard key={t} to={newQuotationPath(customerId, projectId, t)} muted icon={<Plus className="w-5 h-5" />}
                  title={TYPE_LABEL[t]} sub="None yet - tap to start one" meta={TYPE_HINT[t]} />
              );
            }
            const versions = tr.reduce((s, r) => s + r.versionCount, 0);
            return (
              <LevelCard key={t} to={quotationPath(customerId, projectId, t)} icon={<Layers className="w-5 h-5" />}
                title={TYPE_LABEL[t]}
                sub={`${plural(tr.length, 'quotation')} · ${plural(versions, 'version')}`}
                meta={`Last change ${day(tr[0].updatedAt)} · ${TYPE_HINT[t]}`} />
            );
          })}
        </div>
        {pending.length > 0 && <p className="text-sm text-gray-500">Reading {plural(pending.length, 'older quotation')}...</p>}
      </LoadState>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Level 4 - every quotation of one kind, each with its versions
// ---------------------------------------------------------------------------
export function TypeQuotations() {
  const { customerId = NONE, projectId = NONE, type = 'labour' } = useParams();
  const qType = type as QuotationType;
  const navigate = useNavigate();
  const { rows, customers, projects, loading, error } = useQuotationTree();
  const { versions, versionErrors, fetchVersions, deleteQuotation, linkProject } = useQuotationStore();
  const customer = customers.find(c => c.id === customerId);
  const project = projects.find(p => p.id === projectId);
  const here = useMemo(
    () => rows.filter(r => r.customerKey === customerId && r.projectKey === projectId && r.type === qType),
    [rows, customerId, projectId, qType],
  );
  const [actionError, setActionError] = useState('');

  // The version list of each quotation shown - read here, not for every quotation.
  useEffect(() => {
    here.forEach(r => { if (!versions[r.family.id]) fetchVersions(r.family.id); });
  }, [here, versions, fetchVersions]);

  // Refresh when the family says it has more versions than we hold (a new one
  // was saved in another tab or on another phone).
  useEffect(() => {
    here.forEach(r => {
      const held = versions[r.family.id];
      if (held && r.family.versionCount && held.length < r.family.versionCount) fetchVersions(r.family.id);
    });
  }, [here, versions, fetchVersions]);

  const customerName = customerId === NONE ? 'Not linked to a customer' : customer?.name || 'Customer';
  const projectName = projectId === NONE ? 'Not linked to a project' : project?.title || 'Project';
  const ownProjects = projects.filter(p => customerId === NONE || p.customerId === customerId);

  const handleDelete = async (r: QuoteRow) => {
    const n = versions[r.family.id]?.length || r.versionCount;
    if (!window.confirm(`Delete ${r.quotationNumber || 'this quotation'} and all ${plural(n, 'version')}? This cannot be undone.`)) return;
    setActionError('');
    try { await deleteQuotation(r.family.id); }
    catch (e: any) { setActionError(`Could not delete ${r.quotationNumber}: ${e?.message || e}`); }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: 'Quotations', to: '/quotations' },
        { label: customerName, to: quotationPath(customerId) },
        { label: projectName, to: quotationPath(customerId, projectId) },
        { label: TYPE_LABEL[qType] || type },
      ]} />
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <PageTitle title={TYPE_LABEL[qType] || type} subtitle={customerName + ' · ' + projectName} backTo={quotationPath(customerId, projectId)} />
          <p className="text-sm text-gray-500">{customerName} · {projectName}</p>
        </div>
        <NewButton to={newQuotationPath(customerId, projectId, qType)} label={`New ${(TYPE_LABEL[qType] || 'quotation').toLowerCase()}`} />
      </div>

      {actionError && <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-3 text-sm break-words">{actionError}</div>}

      <LoadState loading={loading} error={error} empty={rows.length === 0}>
        {here.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-500">
            None of this kind here. <Link to={quotationPath(customerId, projectId)} className="text-blue-600 hover:underline">Back to {projectName}</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {here.map(r => {
              const vs = versions[r.family.id];
              const vErr = versionErrors[r.family.id];
              return (
                <div key={r.family.id} className="bg-white rounded-lg border border-gray-200 shadow-sm">
                  <div className="p-4 border-b border-gray-100 flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-blue-700">{r.quotationNumber || 'Quotation'}</span>
                        <span className={`px-2 text-xs leading-5 font-semibold rounded-full ${r.family.status === 'Draft' || !r.family.status ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
                          {r.family.status || 'Draft'}
                        </span>
                      </div>
                      <div className="text-sm text-gray-700 mt-1 break-words">{r.subject || 'No subject'}</div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {[r.clientName && `For ${r.clientName}`, r.siteName && `Site: ${r.siteName}`].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button onClick={() => navigate(`/quotations/${r.family.id}/edit`)}
                        className="text-sm px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700">Open latest</button>
                      <button onClick={() => navigate(`/agreements/new?quotationId=${r.family.id}`)}
                        className="text-sm px-3 py-1.5 rounded-md border border-green-600 text-green-700 hover:bg-green-50">Create agreement</button>
                      <button onClick={() => navigate(`/customer-bills/new?quotation=${r.family.id}`)} data-testid={`make-bill-${r.family.id}`}
                        className="text-sm px-3 py-1.5 rounded-md border border-blue-600 text-blue-700 hover:bg-blue-50">Make bill</button>
                      <button onClick={() => handleDelete(r)} title="Delete this quotation"
                        className="text-sm px-2 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {projectId === NONE && ownProjects.length > 0 && (
                    <div className="px-4 py-2 border-b border-gray-100 bg-gray-50 flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-gray-600">Link to a project:</span>
                      <select
                        defaultValue=""
                        onChange={async e => {
                          const pid = e.target.value;
                          if (!pid) return;
                          setActionError('');
                          const owner = projects.find(p => p.id === pid)?.customerId;
                          try { await linkProject(r.family.id, pid, r.family.customerId ? undefined : owner); }
                          catch (err: any) { setActionError(`Could not link ${r.quotationNumber}: ${err?.message || err}`); }
                        }}
                        className="border border-gray-300 rounded px-2 py-1 bg-white"
                      >
                        <option value="">Choose...</option>
                        {ownProjects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                      </select>
                    </div>
                  )}

                  <div className="px-4 py-3">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Versions</div>
                    {vErr ? (
                      <p className="text-sm text-red-700 break-words">Could not read the versions: {vErr}</p>
                    ) : !vs ? (
                      <p className="text-sm text-gray-500">Loading...</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {vs.map(v => {
                          const isCurrent = v.id === r.family.currentVersionId;
                          const when = toDateValue(v.date) || toDateValue(v.createdAt);
                          return (
                            <li key={v.id}>
                              <Link
                                to={isCurrent ? `/quotations/${r.family.id}/edit` : `/quotations/${r.family.id}/edit?version=${v.id}`}
                                className="flex items-center justify-between gap-3 py-2 hover:bg-gray-50 -mx-2 px-2 rounded"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className={`text-sm font-semibold whitespace-nowrap ${isCurrent ? 'text-gray-900' : 'text-gray-600'}`}>Version {v.versionNumber || 1}</span>
                                  {isCurrent && <span className="text-xs bg-blue-100 text-blue-800 rounded-full px-2">latest</span>}
                                  <span className="hidden sm:inline text-sm text-gray-500 truncate">{v.subject && v.subject !== r.subject ? v.subject : ''}</span>
                                </span>
                                <span className="flex items-center gap-2 shrink-0 text-sm text-gray-500">
                                  {day(when)}
                                  <span className="text-blue-600">{isCurrent ? 'Open' : 'View'}</span>
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </LoadState>
    </div>
  );
}
