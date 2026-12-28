import { useEffect, useState } from 'react';
import { useProjectStore } from '../../store/projectStore';
import { useCustomerStore } from '../../store/customerStore';
import { Plus, Edit2, MapPin } from 'lucide-react';
import { ProjectModal } from './ProjectModal';
import type { Project, ProjectStatus } from '../../types';
import { dayStartTs, dayEndTs } from '../../lib/dateRange';
import { PageTitle, BarAction, SearchBox, Chips, RecordCard, Badge, Empty, Field, inputClass, type BadgeTone } from '../../ui';

const statusTone = (status?: string): BadgeTone =>
  status === 'Completed' ? 'green'
    : status === 'Planning' ? 'amber'
      : status === 'In Progress' ? 'blue'
        : status === 'Delayed' ? 'red'
          : 'grey';

type StatusFilter = 'all' | ProjectStatus;
/** Always offered; any other status gets a chip as soon as a site has it, so the chips add up to All. */
const USUAL: ProjectStatus[] = ['In Progress', 'Planning', 'Completed'];
const OTHER: ProjectStatus[] = ['Not Started', 'On Hold', 'Delayed', 'Cancelled'];

export function ProjectList() {
  const { projects, loading, error, subscribeProjects } = useProjectStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // Date Filters
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  useEffect(() => {
    const unsubscribeProj = subscribeProjects();
    const unsubscribeCust = subscribeCustomers();
    return () => {
      unsubscribeProj();
      unsubscribeCust();
    };
  }, [subscribeProjects, subscribeCustomers]);

  const startTs = dayStartTs(startDate);
  const endTs = dayEndTs(endDate);

  const searched = projects.filter(p => {
    let projectTs = 0;
    if (p.createdAt) {
      if (typeof p.createdAt === 'object' && 'toMillis' in p.createdAt) {
        projectTs = (p.createdAt as any).toMillis();
      } else if (typeof p.createdAt === 'object' && 'seconds' in p.createdAt) {
        projectTs = (p.createdAt as any).seconds * 1000;
      } else if (typeof p.createdAt === 'number') {
        projectTs = p.createdAt;
      }
    }

    const matchesSearch = p.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.siteAddress?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDate = projectTs >= startTs && projectTs <= endTs;

    return matchesSearch && matchesDate;
  });
  const filteredProjects = searched.filter(p => status === 'all' || p.status === status);
  const countOf = (s: StatusFilter) => (s === 'all' ? searched.length : searched.filter(p => p.status === s).length);

  const openNewProjectModal = () => {
    setEditingProject(null);
    setIsModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setIsModalOpen(true);
  };

  const title = <PageTitle title="Sites" actions={<BarAction icon={Plus} label="New Site" showLabel="always" onClick={openNewProjectModal} />} />;

  if (loading) return <>{title}<div className="p-8 text-muted">Loading sites…</div></>;
  if (error) return <>{title}<div className="p-8 text-red-700" role="alert">{error}</div></>;

  return (
    <div className="space-y-4">
      {title}

      {/* Find: search, then the dates side by side, then status. */}
      <div className="space-y-3">
        <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Search sites…" />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-3">
          <Field label="From" className="sm:w-44">
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="To" className="sm:w-44">
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className={inputClass} />
          </Field>
          {(startDate || endDate || searchTerm || status !== 'all') && (
            <button
              onClick={() => { setStartDate(''); setEndDate(''); setSearchTerm(''); setStatus('all'); }}
              className="col-span-2 min-h-[44px] justify-self-start text-sm font-medium text-accent-ink hover:underline sm:col-span-1"
            >
              Clear filters
            </button>
          )}
        </div>
        <Chips
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'All', count: countOf('all') },
            ...[...USUAL, ...OTHER.filter(s => s === status || countOf(s) > 0)]
              .map(s => ({ value: s as StatusFilter, label: s, count: countOf(s) })),
          ]}
        />
      </div>

      {/* One card per site - name, customer, status and value, readable without scrolling
          sideways at any width (19 Nov 2026; Shree Radhe style 26 Nov 2026). */}
      <div className="grid gap-3 lg:grid-cols-2" data-testid="sites-cards">
        {filteredProjects.map(project => {
          const customer = customers.find(c => c.id === project.customerId);
          return (
            <RecordCard
              key={project.id}
              to={`/projects/${project.id}`}
              testid={'site-card-' + project.id}
              title={project.title}
              sub={
                <>
                  {customer ? customer.name : customers.length ? 'No customer linked' : '…'}
                  {project.siteAddress ? ' · ' + project.siteAddress : ''}
                  {project.type ? <span className="block">{project.type}</span> : null}
                  {/* DEMO: work done, from the site's stages (which roll up from its schedule). */}
                  <span className="mt-1.5 flex items-center gap-2" data-testid={'site-card-progress-' + project.id}>
                    <span className="h-1.5 w-24 rounded-full bg-gray-100">
                      <span className="block h-1.5 rounded-full bg-accent" style={{ width: Math.min(100, project.progressPercentage || 0) + '%' }} />
                    </span>
                    <span className="tabular-nums">{Math.round(project.progressPercentage || 0)}% done</span>
                  </span>
                </>
              }
              amount={`₹${(project.agreedValue || 0).toLocaleString('en-IN')}`}
              amountSub="Contract Value"
              badge={<Badge tone={statusTone(project.status)}>{project.status}</Badge>}
              action="Open site"
              extra={
                <button
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-accent-ink"
                  onClick={() => openEditModal(project)}
                  aria-label={'Edit ' + project.title}
                  title="Edit Site"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
              }
            />
          );
        })}
      </div>
      {filteredProjects.length === 0 && <Empty icon={MapPin} title="No sites found." />}

      {isModalOpen && (
        <ProjectModal
          projectToEdit={editingProject}
          onClose={() => {
            setIsModalOpen(false);
            setEditingProject(null);
          }}
        />
      )}
    </div>
  );
}
