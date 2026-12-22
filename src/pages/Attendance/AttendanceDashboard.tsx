import { useState, useEffect, useMemo, useRef } from 'react';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useWorkforceCategoryStore, categoryLabel } from '../../store/workforceCategoryStore';
import { useContractorStore } from '../../store/contractorStore';
import { helperTotal, dayEarnings, shareOfPayment } from '../../lib/ledger';
import { useProjectStore } from '../../store/projectStore';
import { format, startOfDay, addDays, subDays } from 'date-fns';
import { Loader2, Calendar, ChevronLeft, ChevronRight, Calculator, History, AlertTriangle, X, UserPlus, CheckCircle2, ArrowRightLeft, ClipboardList } from 'lucide-react';
import { WorkforceModal } from '../Workforce/WorkforceModal';
import { PageTitle, BarAction, Tabs, Segment, SearchBox } from '../../ui';
import { Link, useSearchParams } from 'react-router-dom';
import { WorkforceType, AttendanceRecord } from '../../types';
import { InfoTip } from '../../components/InfoTip';
import { attendanceListPeople, needsSite } from '../../lib/attendanceList';
import { amountAt, fractionLabel, isAtSite, isSplit, partsLabel, partsOf, splitAmount, SHARE_CHOICES, withShare, withSite, withoutSite } from '../../lib/siteParts';
import { SheetFrame } from '../../ui/SheetFrame';

/** The site last marked on this device - a convenience only, so a missing value is fine. */
const LAST_SITE_KEY = 'attendance.lastSite';
function readLastSite(): string {
  try { return localStorage.getItem(LAST_SITE_KEY) || ''; } catch { return ''; }
}
function writeLastSite(id: string) {
  try { localStorage.setItem(LAST_SITE_KEY, id); } catch { /* private window - nothing to keep */ }
}

export function AttendanceDashboard() {
  const [activeTab, setActiveTab] = useState<'entry' | 'history'>('entry');
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()).getTime());
  const isToday = selectedDate === startOfDay(new Date()).getTime();
  /** Which site the day's work is being recorded against. Without this, wages
   *  can never be attributed to a project - previously every record saved as
   *  "General / Not project-specific". */
  const [siteProjectId, setSiteProjectId] = useState('');

  /**
   * NOT MARKED / MARKED (Ashwath, 26 Nov 2026, from his client): with 40 men on one
   * list, the ones already done and the ones still to do sit in the same column and
   * the owner scrolls up and down hunting. Marking a man moves him out of "Not
   * marked", so that list gets shorter as the day is done; "Marked" is where his
   * times, overtime and helpers are filled in or corrected.
   */
  const [view, setView] = useState<'todo' | 'done'>('todo');
  const [search, setSearch] = useState('');
  /** The mark just made from "Not marked" - offered back for a few seconds. */
  const [undo, setUndo] = useState<{ workforceId: string; name: string; status: string; date: number } | null>(null);
  const [showAddWorker, setShowAddWorker] = useState(false);
  /** Men being marked right now - their buttons wait, so a double tap is one mark.
   *  Only HIS buttons: with weak signal a save can take a while, and the next man
   *  must not wait for it. */
  const [marking, setMarking] = useState<Set<string>>(new Set());

  // History filters
  const [startDate, setStartDate] = useState(subDays(startOfDay(new Date()), 7).getTime());
  const [endDate, setEndDate] = useState(startOfDay(new Date()).getTime());
  const [typeFilter, setTypeFilter] = useState<WorkforceType | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Present' | 'Half-day' | 'Absent'>('All');

  const { records, wagePayments, loading, subscribeByDateRange, subscribeWagePayments, saveRecord, clearRecord, payWages, setDayParts } = useAttendanceStore();
  const [advanceTarget, setAdvanceTarget] = useState<{ id: string; name: string } | null>(null);
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [savingAdvance, setSavingAdvance] = useState(false);
  const { workforce, loading: wfLoading, subscribeWorkforce } = useWorkforceStore();
  const { categories, subscribe: subscribeCategories } = useWorkforceCategoryStore();
  // EVERY contract, live. This used to read `assignments` - only the contracts of
  // whichever site's Contractors tab was opened last in this session - so a man put
  // on a site as a contractor appeared here only after visiting that tab, and
  // vanished again on a reload (Ashwath, 19 Nov 2026: "sometimes it's only showing
  // after a couple of refreshes").
  const { allAssignments: assignments, subscribeAllAssignments } = useContractorStore();
  const { projects, subscribeProjects } = useProjectStore();

  useEffect(() => {
    const unsubs = [subscribeWorkforce(), subscribeProjects(), subscribeWagePayments()];
    return () => unsubs.forEach(u => u());
  }, [subscribeWorkforce, subscribeProjects, subscribeWagePayments]);

  /** Cash handed to someone on site today. Recorded against their wage
   *  balance, so the week-end settle-up is automatically reduced by it. */
  const handleGiveAdvance = async () => {
    if (!advanceTarget) return;
    const amount = Number(advanceAmount);
    if (!amount || amount <= 0) return alert('Enter a valid amount');

    setSavingAdvance(true);
    try {
      await payWages({
        workforceId: advanceTarget.id,
        workforceName: advanceTarget.name,
        amount,
        paymentMethod: 'Cash',
        isAdvance: true,
        date: selectedDate,
      });
      setAdvanceTarget(null);
      setAdvanceAmount('');
    } catch (e: any) {
      alert('Failed to record advance: ' + e.message);
    } finally {
      setSavingAdvance(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'entry') {
      const unsub = subscribeByDateRange(selectedDate, selectedDate);
      return () => unsub();
    } else {
      const unsub = subscribeByDateRange(startDate, endDate);
      return () => unsub();
    }
  }, [activeTab, selectedDate, startDate, endDate, subscribeByDateRange]);

  const handleDateChange = (days: number) => {
    setSelectedDate(prev => addDays(new Date(prev), days).getTime());
  };

  /**
   * When you open a day that already has attendance on it, jump to the site it
   * was recorded against — but ONLY until you choose a site yourself.
   *
   * This used to run on every change to `records`, so the moment you marked
   * somebody at Site B the list re-read the first record of the day (Site A) and
   * threw you back to Site A. With one mason running two teams that is not a
   * cosmetic bug: the next man you marked would have been saved against the
   * wrong site (found 26 Sep 2026 while testing exactly that case).
   */
  const sitePickedForDate = useRef<number | null>(null);
  const openSites = useMemo(
    () => projects.filter(p => p.status !== 'Completed' && p.status !== 'Cancelled'),
    [projects],
  );
  // Opened from a site ("Mark attendance" on its page): that site, chosen.
  const [searchParams] = useSearchParams();
  const siteParam = searchParams.get('site');
  useEffect(() => {
    if (siteParam && openSites.some(p => p.id === siteParam)) {
      sitePickedForDate.current = selectedDate;
      setSiteProjectId(siteParam);
    }
    // Only when the link is followed - after that the picker is his.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteParam, openSites.length]);

  useEffect(() => {
    if (activeTab !== 'entry') return;
    if (sitePickedForDate.current === selectedDate) return; // the user has chosen
    // 1. the site this day was already marked against;
    const existing = records.find(r => r.date === selectedDate && r.projectId);
    if (existing?.projectId) { setSiteProjectId(existing.projectId); return; }
    // 2. the site he marked last time (most owners mark the same site every day);
    // 3. the only site there is. Otherwise nothing, and the screen asks.
    const last = readLastSite();
    if (last && openSites.some(p => p.id === last)) setSiteProjectId(last);
    else setSiteProjectId(openSites.length === 1 ? openSites[0].id : '');
  }, [activeTab, selectedDate, records, openSites]);

  /** Remembers that the site on screen is the user's choice for this day. */
  const chooseSite = (projectId: string) => {
    sitePickedForDate.current = selectedDate;
    setSiteProjectId(projectId);
    writeLastSite(projectId);
  };

  // The undo offer goes away by itself.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);
  // A new day or a new site starts on the people still to do.
  useEffect(() => { setView('todo'); setUndo(null); }, [selectedDate, siteProjectId]);
  // Undo is for the tap just made on "Not marked" - it goes when he looks elsewhere.
  useEffect(() => { if (view !== 'todo') setUndo(null); }, [view]);

  useEffect(() => subscribeCategories(), [subscribeCategories]);
  useEffect(() => subscribeAllAssignments(), [subscribeAllAssignments]);

  const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

  /**
   * Money already handed over for this man ON OR AFTER a day - his own payments
   * and his share of a payment made through his head. If there is any, changing
   * that day changes a week that has been settled, and the screen must say so
   * rather than quietly leaving him "paid ahead".
   */
  const paidSince = (workforceId: string, date: number) =>
    wagePayments
      .filter(p => !p.voided && !p.isAdvance && p.date >= date)
      // His own share only - a head's team payment also carried his men's money
      // (lib/ledger.ts shareOfPayment).
      .reduce((sum, p) => sum + shareOfPayment(p, workforceId).own, 0);

  /** Back to "not marked". The confirm states the money that goes with it. */
  const handleClear = async (record: AttendanceRecord) => {
    const person = workforce.find(w => w.id === record.workforceId);
    const name = person?.name || 'this person';
    const amount = dayEarnings(record);
    const helpers = record.unnamedHelpers?.count || 0;
    const paid = paidSince(record.workforceId, record.date);
    const lines = [
      'Remove ' + name + "'s attendance for " + format(record.date, 'dd MMM yyyy') + '?',
      '',
      amount > 0
        ? inr(amount) + ' comes off what he is owed' + (helpers ? ' (his ' + helpers + ' helper' + (helpers === 1 ? '' : 's') + ' included).' : '.')
        : 'No wage was recorded for this day.',
    ];
    if (paid > 0 && amount > 0) {
      lines.push('', inr(paid) + ' has already been paid to him since that day. If that payment covered this day, he may now show as paid ahead - nothing is taken back automatically. His balance is on the wages page.');
    }
    if (!window.confirm(lines.join('\n'))) return;
    try {
      await clearRecord(record.workforceId, record.date);
    } catch (e: any) {
      alert('Could not remove the attendance: ' + (e?.message || e));
    }
  };

  /** True when the mark was saved - the "Not marked" list offers it back as Undo. */
  const handleStatusChange = async (workforceId: string, status: 'Present' | 'Half-day' | 'Absent'): Promise<boolean> => {
    const person = workforce.find(w => w.id === workforceId);
    if (!person) return false;

    // Daily-paid people are only ever marked against a site (27 Nov 2026); monthly
    // staff may be marked with no site. The buttons are dimmed too - this is the lock.
    if (!siteProjectId && needsSite(person)) {
      alert(
        'Choose the site first. ' + person.name + ' is paid by the day, so his day must count to a site.\n\n'
        + 'Only monthly staff (Permanent Employee, Site Staff) can be marked with no site.',
      );
      return false;
    }

    // Tapping the button that is already lit takes the mark off again.
    const current = recordOf(workforceId);
    if (current && current.status === status) { await handleClear(current); return false; }

    // A man has ONE day. Marking him here when he is already marked at another
    // site moves that day - and moves his wage off that site's cost. Never do
    // that silently.
    const elsewhere = otherSiteRecordOf(workforceId);
    if (elsewhere) {
      const ok = window.confirm(
        [
          person.name + ' is already marked ' + elsewhere.status.toLowerCase() + ' at ' + siteName(elsewhere.projectId) + ' today.',
          '',
          'A man has one day, so this will MOVE his day — and his wage — off that site and onto this one.',
          '',
          'Move it?',
        ].join('\n'),
      );
      if (!ok) return false;
    }

    const byJob = paidByJob(person);
    let wagesEarned = 0;
    if (person.dailyWage && !byJob) {
      if (status === 'Present') wagesEarned = person.dailyWage;
      if (status === 'Half-day') wagesEarned = person.dailyWage / 2;
    }

    // Changing a day that was worked into Absent takes money off a man. Say how
    // much, and say it louder if that week has already been paid.
    if (current && status === 'Absent' && dayEarnings(current) > 0) {
      const losing = dayEarnings(current);
      const paid = paidSince(workforceId, selectedDate);
      const lines = [
        'Mark ' + person.name + ' absent on ' + format(selectedDate, 'dd MMM yyyy') + '?',
        '',
        inr(losing) + ' comes off what he is owed (wage, overtime and any helpers for that day).',
      ];
      if (paid > 0) lines.push('', inr(paid) + ' has already been paid to him since that day. If that payment covered this day, he may now show as paid ahead - nothing is taken back automatically. His balance is on the wages page.');
      if (!window.confirm(lines.join('\n'))) return false;
    }

    try {
      await saveRecord({
        date: selectedDate,
        // A day split between sites keeps its first site and its parts when re-marked;
        // a day MOVED here from another site comes whole (its parts are taken off).
        projectId: current && isSplit(current) ? current.projectId : (siteProjectId || undefined),
        ...(elsewhere && elsewhere.siteParts ? { siteParts: undefined } : {}),
        workforceId,
        status,
        wagesEarned,
        // Who he came under TODAY. Kept on the day, not read from the person
        // later, so an old week still adds up the way it was paid.
        headId: person.worksUnderId || undefined,
        // An absent man earned nothing: his overtime and the helpers he brought
        // must go too. Passing them as undefined is what removes them (see
        // saveRecord) - leaving them out would keep the old figures on the day.
        // Paid by the job: the day is a record of who came, never money (UPGRADES 18).
        // If he is no longer paid by the job, a re-mark takes the old flag off.
        ...(byJob ? { paidByJob: true } : current?.paidByJob ? { paidByJob: undefined, menCount: undefined } : {}),
        ...(status === 'Absent' ? { overtimeAmount: undefined, unnamedHelpers: undefined, menCount: undefined } : {}),
      }, person.name);
      return true;
    } catch (e: any) {
      alert('Could not save the attendance: ' + (e?.message || e));
      return false;
    }
  };

  /** Marked from "Not marked": he leaves that list, and the mark can be taken back. */
  const markFromTodo = async (workforceId: string, status: 'Present' | 'Half-day' | 'Absent') => {
    const person = workforce.find(w => w.id === workforceId);
    if (marking.has(workforceId)) return;
    setMarking(prev => new Set(prev).add(workforceId));
    try {
      const saved = await handleStatusChange(workforceId, status);
      if (saved && person) setUndo({ workforceId, name: person.name, status, date: selectedDate });
    } finally {
      setMarking(prev => { const next = new Set(prev); next.delete(workforceId); return next; });
    }
  };

  /** Takes back the mark just made. It was a fresh day a few seconds ago - nothing paid against it. */
  const handleUndo = async () => {
    if (!undo) return;
    const u = undo;
    setUndo(null);
    try {
      await clearRecord(u.workforceId, u.date);
    } catch (e: any) {
      alert('Could not take the mark back: ' + (e?.message || e));
    }
  };

  /** Adjust what a person earned on this specific day, overriding their usual rate. */
  const handleAmountChange = async (
    workforceId: string,
    field: 'wagesEarned' | 'overtimeAmount',
    raw: string
  ) => {
    const person = workforce.find(w => w.id === workforceId);
    const existing = recordOf(workforceId);
    if (!person || !existing) return;

    const value = raw === '' ? 0 : Number(raw);
    if (Number.isNaN(value) || value < 0) return;
    if ((existing[field] || 0) === value) return; // nothing actually changed

    await saveRecord({
      date: selectedDate,
      projectId: existing.projectId ?? (siteProjectId || undefined),
      workforceId,
      status: existing.status,
      wagesEarned: field === 'wagesEarned' ? value : (existing.wagesEarned || 0),
      overtimeAmount: field === 'overtimeAmount' ? value : (existing.overtimeAmount || 0),
      headId: existing.headId ?? (person.worksUnderId || undefined),
      unnamedHelpers: existing.unnamedHelpers,
    }, person.name);
  };

  /**
   * The men who came with a head but have no record of their own. Saved on the
   * head's day. Marking the head present first is required - there is no day to
   * hang them on otherwise, and the screen says so rather than failing silently.
   */
  /**
   * The men who came with a head but have no record of their own.
   *
   * `count` says how many turned up; `amounts[i]` is what EACH one is paid that
   * day, because they are not always worth the same (the client, 25 Sep 2026:
   * Ramesh brings three men and the staff types an amount for each). A new box
   * starts at the head's own day rate and is then edited.
   */
  const handleHelpersChange = async (
    headId: string,
    field: 'count' | 'amount',
    raw: string,
    index = 0,
  ) => {
    const head = workforce.find(w => w.id === headId);
    const existing = recordOf(headId);
    if (!head) return;
    if (!existing) {
      alert('Mark ' + head.name + ' present first, then add the helpers who came with him.');
      return;
    }
    const value = raw === '' ? 0 : Number(raw);
    if (Number.isNaN(value) || value < 0) return;

    const current = existing.unnamedHelpers || { count: 0, rate: head.dailyWage || 0, amounts: [] as number[] };
    const fallback = current.rate || head.dailyWage || 0;
    // Older records carry one rate for everybody; spread it into per-man
    // amounts the first time one of them is edited, so nothing changes value
    // just because the screen was opened.
    const currentAmounts: number[] = current.amounts && current.amounts.length
      ? [...current.amounts]
      : Array.from({ length: current.count || 0 }, () => fallback);

    let nextCount = current.count || 0;
    let nextAmounts = currentAmounts;

    if (field === 'count') {
      nextCount = value;
      if (value > currentAmounts.length) {
        // New men start on the head's rate rather than zero - a helper priced at
        // nothing silently loses a man's pay from the team total.
        nextAmounts = [...currentAmounts, ...Array.from({ length: value - currentAmounts.length }, () => fallback)];
      } else {
        nextAmounts = currentAmounts.slice(0, value);
      }
    } else {
      nextAmounts = [...currentAmounts];
      nextAmounts[index] = value;
    }

    const same = nextCount === (current.count || 0)
      && nextAmounts.length === currentAmounts.length
      && nextAmounts.every((a, i) => a === currentAmounts[i]);
    if (same) return;

    await saveRecord({
      date: selectedDate,
      projectId: existing.projectId ?? (siteProjectId || undefined),
      workforceId: headId,
      status: existing.status,
      wagesEarned: existing.wagesEarned || 0,
      overtimeAmount: existing.overtimeAmount || 0,
      headId: existing.headId,
      // Zero helpers is stored as nothing, so an empty box does not leave
      // "0 men" sitting on the day.
      unnamedHelpers: nextCount > 0
        ? { count: nextCount, rate: fallback, amounts: nextAmounts }
        : undefined,
    }, head.name);
  };

  const filteredHistory = useMemo(() => {
    return records
      .filter(r => {
        const person = workforce.find(w => w.id === r.workforceId);
        if (!person) return false;
        if (typeFilter !== 'All' && person.type !== typeFilter) return false;
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => b.date - a.date);
  }, [records, workforce, typeFilter, statusFilter]);

  if (wfLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-navy-600" />
      </div>
    );
  }

  // Everyone whose money is worked out from the days he works, plus contractors on
  // a job price (Ashwath, 19 Nov 2026: marked present with how many men came, no
  // wage). Subcontractors were once left out entirely, which was wrong: the
  // painting team IS counted daily (client, 25 Sep 2026).
  //
  // EVERYONE IS LISTED, WHATEVER THE SITE (Ashwath, 26 Nov 2026, from his client):
  // "there is no need for adding everyone on the workforce and also then adding the
  // people from the workforce into individual sites ... giving attendance against
  // the site itself is already enough." Until then a man had to be put on a site
  // before he could be marked there (26 Sep 2026). Now the site chosen above is
  // simply where the day is recorded, and the site's Labour tab is read from it.
  // One rule, shared with Home's "N not marked today" tile (lib/attendanceList.ts).
  const dayPaidPeople = attendanceListPeople(workforce);
  const selectedProject = siteProjectId ? projects.find(p => p.id === siteProjectId) : null;
  const siteName = (projectId?: string) =>
    projectId ? (projects.find(p => p.id === projectId)?.title || 'another site') : 'no site';

  /**
   * This man's day AT THE SITE BEING VIEWED.
   *
   * Attendance is one record per man per day, with the site as a field - which is
   * right, because a man cannot be paid twice for one day. The screen must
   * therefore not show Site A's day while Site B is selected: it did, and marking
   * him there would have quietly moved his wage from one site to the other
   * (found 26 Sep 2026).
   */
  const recordOf = (personId: string) =>
    records.find(r =>
      r.workforceId === personId &&
      r.date === selectedDate &&
      (!siteProjectId || isAtSite(r, siteProjectId)));

  /** His day, if it was marked somewhere else today - another site, or no site. */
  const otherSiteRecordOf = (personId: string) =>
    siteProjectId
      ? records.find(r =>
          r.workforceId === personId &&
          r.date === selectedDate &&
          !isAtSite(r, siteProjectId))
      : undefined;

  // The three lists. "Not marked" = no day anywhere yet. "Marked" = his day is
  // here (with no site chosen: anywhere). A man marked at another site has his
  // day already, so he is not "to do" - he is listed apart, to move if wrong.
  const dayOf = new Map(records.filter(r => r.date === selectedDate).map(r => [r.workforceId, r]));
  const todoPeople = dayPaidPeople.filter(w => !dayOf.has(w.id));
  const donePeople = dayPaidPeople.filter(w => !!recordOf(w.id));
  const elsewherePeople = dayPaidPeople.filter(w => !!otherSiteRecordOf(w.id));
  const needle = search.trim().toLowerCase();
  const matches = (w: { name: string }) => !needle || w.name.toLowerCase().includes(needle);

  // Teams: a head, then the men who come under him; everyone else stands alone.
  // The week's money is handed to the head, so the day is laid out the way it is
  // paid. A head is grouped only on the list he or one of his men is on.
  const hasMen = (headId: string) => dayPaidPeople.some(w => w.worksUnderId === headId);
  const grouped = (list: typeof dayPaidPeople) => {
    const ids = new Set(list.map(w => w.id));
    const headIds = new Set(
      list.flatMap(w => [hasMen(w.id) ? w.id : '', w.worksUnderId && dayPaidPeople.some(h => h.id === w.worksUnderId) ? w.worksUnderId : ''])
        .filter(Boolean),
    );
    const teams = dayPaidPeople
      .filter(h => headIds.has(h.id))
      .map(head => ({ head, headListed: ids.has(head.id), men: list.filter(w => w.worksUnderId === head.id) }));
    const loners = list.filter(w => !headIds.has(w.id) && !(w.worksUnderId && headIds.has(w.worksUnderId)));
    return { teams, loners };
  };

  /** All of a head's men, whichever list they are on - for the team's count and cost. */
  const membersOf = (headId: string) => dayPaidPeople.filter(w => w.worksUnderId === headId);

  /** "Coolie · Mason · job price" - type, line of work, and how he is paid if not by the day. */
  const workerLine = (w: { type: string; categoryId?: string; trade?: string; id: string; payBasis?: string; dailyWage?: number }) => {
    const trade = categoryLabel(categories, w.categoryId, w.trade);
    return [w.type, trade === '—' ? '' : trade, paidByJob(w) ? 'job price' : ''].filter(Boolean).join(' · ');
  };
  /** How many men a head brought on the day being viewed, including unnamed helpers. */
  const menWithHead = (headId: string) => {
    const headRecord = recordOf(headId);
    const named = membersOf(headId).filter(m => {
      const r = recordOf(m.id);
      return r && (r.status === 'Present' || r.status === 'Half-day');
    }).length;
    const headPresent = headRecord && (headRecord.status === 'Present' || headRecord.status === 'Half-day') ? 1 : 0;
    return named + headPresent + (headRecord?.unnamedHelpers?.count || 0);
  };

  /** What the whole team cost on the day being viewed. */
  const teamCost = (headId: string) => {
    const ids = [headId, ...membersOf(headId).map(m => m.id)];
    const wages = records
      .filter(r =>
        r.date === selectedDate &&
        ids.includes(r.workforceId) &&
        (!siteProjectId || isAtSite(r, siteProjectId)))
      // This site's part of a day split between sites.
      .reduce((sum, r) => {
        const full = (r.wagesEarned || 0) + (r.overtimeAmount || 0);
        return sum + (siteProjectId ? amountAt(r, siteProjectId, full) : full);
      }, 0);
    const headRecord = recordOf(headId);
    const helpers = headRecord ? helperTotal(headRecord) : 0;
    return wages + (headRecord && siteProjectId ? amountAt(headRecord, siteProjectId, helpers) : helpers);
  };

  /** Paid by the job, not by the day: on a job-price basis, or a contractor with no
   *  daily rate who has a live contract. His attendance carries no wage. */
  function paidByJob(w: { id: string; type?: string; payBasis?: string; dailyWage?: number }) {
    if (w.payBasis === 'contract') return true;
    return (w.type === 'Contractor' || w.type === 'Subcontractor') && !w.dailyWage
      && assignments.some(a => a.workforceId === w.id && a.status === 'active');
  }

  /** How many men a contractor on a job price brought (no money attached). */
  const handleMenCount = async (personId: string, raw: string) => {
    const person = workforce.find(w => w.id === personId);
    const existing = recordOf(personId);
    if (!person || !existing) return;
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    if ((existing.menCount || 0) === n) return;
    try {
      await saveRecord({ ...existing, wagesEarned: 0, paidByJob: true, menCount: n > 0 ? n : undefined } as any, person.name);
    } catch (e: any) {
      alert('Could not save how many men came: ' + (e?.message || e));
    }
  };

  /** Saves a day's parts at several sites; the pay does not change. */
  const changeParts = async (record: AttendanceRecord, parts: { projectId: string; share: number }[]) => {
    try {
      await setDayParts(record, parts);
    } catch (e: any) {
      alert('Could not save the sites for this day: ' + (e?.message || e));
    }
  };

  /**
   * WHERE HIS DAY WAS (27 Nov 2026): one site, or parts of the day at two or three.
   * "₹900 = Akhas ½ ₹450 + Rajiv Nagar ½ ₹450" - the day's pay never changes; each
   * site is charged its part. No check-in times: parts of the day, as the owner says it.
   */
  const renderSites = (record: AttendanceRecord) => {
    const parts = partsOf(record);
    const total = dayEarnings(record);
    const amounts = splitAmount(total, parts);
    const others = openSites.filter(p => !parts.some(x => x.projectId === p.id));
    const split = parts.length > 1;
    return (
      <div className="basis-full rounded-lg border border-gray-200 bg-white p-2.5 text-sm" data-testid={'att-sites-' + record.workforceId}>
        {split ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {parts.map((p, i) => (
                <span key={p.projectId} className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-slate-50 pl-3 pr-1 py-1">
                  <span className="max-w-[10rem] truncate text-gray-900">{siteName(p.projectId)}</span>
                  <select
                    value={SHARE_CHOICES.find(c => Math.abs(c.value - p.share) < 0.01)?.value ?? p.share}
                    onChange={e => changeParts(record, withShare(parts, p.projectId, Number(e.target.value)))}
                    className="rounded border border-gray-300 bg-white px-1 py-0.5 text-sm"
                    aria-label={'Part of the day at ' + siteName(p.projectId)}
                    data-testid={'att-share-' + record.workforceId + '-' + p.projectId}
                  >
                    {!SHARE_CHOICES.some(c => Math.abs(c.value - p.share) < 0.01) && <option value={p.share}>{fractionLabel(p.share)}</option>}
                    {SHARE_CHOICES.map(c => <option key={c.label} value={c.value}>{c.label}</option>)}
                  </select>
                  <span className="text-gray-700">₹{amounts[i].toLocaleString('en-IN')}</span>
                  <button
                    type="button"
                    onClick={() => changeParts(record, withoutSite(parts, p.projectId))}
                    className="rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-red-600"
                    aria-label={'Not at ' + siteName(p.projectId) + ' today'}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-[13px] text-muted" data-testid={'att-split-sum-' + record.workforceId}>
              ₹{total.toLocaleString('en-IN')} = {parts.map((p, i) => siteName(p.projectId) + ' ' + fractionLabel(p.share) + ' ₹' + amounts[i].toLocaleString('en-IN')).join(' + ')}
            </p>
          </>
        ) : (
          <span className="text-gray-600">All day at <b className="text-gray-900">{siteName(record.projectId)}</b></span>
        )}
        {others.length > 0 && parts.length < 4 && (
          <select
            value=""
            onChange={e => e.target.value && changeParts(record, withSite(parts, e.target.value))}
            className="mt-2 block rounded-lg border border-dashed border-accent/50 bg-white px-2 py-1.5 text-sm font-medium text-accent-ink"
            data-testid={'att-add-site-' + record.workforceId}
          >
            <option value="">+ {split ? 'Another site' : 'Worked at another site too'}</option>
            {others.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
      </div>
    );
  };

  // Advances already given on the day being viewed.
  const advancesToday = wagePayments.filter(p => p.isAdvance && p.date === selectedDate);

  /**
   * One man's row. `isMember` indents him under his head, so the screen reads
   * the way the money is actually paid: the team first, its men beneath it.
   */
  const renderPerson = (person: any, isMember = false) => {
                const record = recordOf(person.id);
                const status = record?.status || null;
                const worked = status === 'Present' || status === 'Half-day';

                return (
                  <div key={person.id} className={`p-4 transition-colors ${isMember ? 'pl-8 md:pl-16 bg-slate-50/40' : ''}`} data-testid={'att-done-' + person.id}>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 shrink-0 rounded-full bg-navy-100 text-navy-700 flex items-center justify-center font-bold text-lg">
                          {person.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-gray-900 flex flex-wrap items-center gap-x-2">
                            {person.name}
                            {/* With no site chosen the list is company-wide: say where each day is. */}
                            {!siteProjectId && record && (
                              <span className="text-xs font-normal text-gray-600 bg-slate-100 rounded px-1.5 py-0.5">{partsLabel(record, (id) => siteName(id))}</span>
                            )}
                          </h4>
                          <p className="text-sm text-gray-500 truncate">{workerLine(person)}</p>
                        </div>
                      </div>

                      <div className="flex space-x-2 w-full md:w-auto">
                        <button
                          onClick={() => handleStatusChange(person.id, 'Present')}
                          className={`flex-1 md:flex-none min-w-0 px-2 sm:px-6 py-2 rounded-md font-medium text-sm whitespace-nowrap transition-colors border ${status === 'Present' ? 'bg-green-100 border-green-500 text-green-800 shadow-sm' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                        >
                          Present
                        </button>
                        <button
                          onClick={() => handleStatusChange(person.id, 'Half-day')}
                          className={`flex-1 md:flex-none min-w-0 px-2 sm:px-6 py-2 rounded-md font-medium text-sm whitespace-nowrap transition-colors border ${status === 'Half-day' ? 'bg-yellow-100 border-yellow-500 text-yellow-800 shadow-sm' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                        >
                          Half-day
                        </button>
                        <button
                          onClick={() => handleStatusChange(person.id, 'Absent')}
                          className={`flex-1 md:flex-none min-w-0 px-2 sm:px-6 py-2 rounded-md font-medium text-sm whitespace-nowrap transition-colors border ${status === 'Absent' ? 'bg-red-100 border-red-500 text-red-800 shadow-sm' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                        >
                          Absent
                        </button>
                        {/* Back to "not marked". Without this a wrong tap could only
                            be turned into Absent, never undone. */}
                        {record && (
                          <button
                            onClick={() => handleClear(record)}
                            className="shrink-0 px-2.5 py-2 rounded-md text-sm border border-gray-300 text-gray-500 bg-white hover:bg-gray-50 hover:text-red-600"
                            title="Remove this mark - back to not marked"
                            aria-label={'Remove attendance for ' + person.name}
                            data-testid={'attendance-clear-' + person.id}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Contractor on a job price: who came, and how many men - no money (UPGRADES 18). */}
                    {worked && paidByJob(person) && (
                      <div className="mt-3 ml-0 md:ml-14 flex flex-wrap items-center gap-3" data-testid={"attendance-job-" + person.id}>
                        <label htmlFor={"men-" + person.id} className="text-sm font-medium text-gray-700">Men with him today</label>
                        <input
                          id={"men-" + person.id}
                          type="number"
                          min="0"
                          inputMode="numeric"
                          defaultValue={record?.menCount ?? ""}
                          key={"men-" + person.id + "-" + selectedDate + "-" + (record?.menCount ?? "")}
                          onBlur={e => handleMenCount(person.id, e.target.value)}
                          className="w-20 border border-gray-300 rounded-lg p-2 text-base text-center"
                          placeholder="0"
                          data-testid={"attendance-men-" + person.id}
                        />
                        <span className="text-sm text-gray-500">Paid by the job, no daily wage</span>
                      </div>
                    )}

                    {/* What they actually earned that day. Pre-filled from their
                        usual rate, but changeable - site pay varies. */}
                    {worked && !paidByJob(person) && (
                      <div className="mt-3 ml-0 md:ml-14 flex flex-wrap items-end gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">Wage for this day (₹)</label>
                          <input
                            type="number"
                            min="0"
                            defaultValue={record?.wagesEarned ?? ''}
                            key={`w-${person.id}-${selectedDate}-${record?.wagesEarned}`}
                            onBlur={e => handleAmountChange(person.id, 'wagesEarned', e.target.value)}
                            className="w-32 border border-gray-300 rounded p-1.5 text-sm"
                            placeholder={person.dailyWage ? String(person.dailyWage) : 'No rate set'}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">Overtime (₹)</label>
                          <input
                            type="number"
                            min="0"
                            defaultValue={record?.overtimeAmount ?? ''}
                            key={`o-${person.id}-${selectedDate}-${record?.overtimeAmount}`}
                            onBlur={e => handleAmountChange(person.id, 'overtimeAmount', e.target.value)}
                            className="w-28 border border-gray-300 rounded p-1.5 text-sm"
                            placeholder="0"
                          />
                        </div>
                        <div className="text-sm text-gray-600 pb-2">
                          Total: <strong className="text-gray-900">
                            ₹{((record?.wagesEarned || 0) + (record?.overtimeAmount || 0)).toLocaleString('en-IN')}
                          </strong>
                        </div>
                        {!person.dailyWage && !record?.wagesEarned && (
                          <span className="flex items-center gap-1 text-xs text-amber-700 pb-2">
                            <AlertTriangle className="w-3.5 h-3.5" /> No usual rate — type the amount
                          </span>
                        )}

                        {record && record.projectId && renderSites(record)}

                        <div className="pb-1 flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => { setAdvanceTarget({ id: person.id, name: person.name }); setAdvanceAmount(''); }}
                            className="px-2.5 py-1.5 text-xs font-medium border border-amber-300 text-amber-800 bg-amber-50 rounded hover:bg-amber-100"
                            title="Cash given to this person today — reduces what's owed at settle-up"
                          >
                            + Advance
                          </button>
                          {advancesToday
                            .filter(p => p.workforceId === person.id)
                            .map(p => (
                              <span key={p.id} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                                ₹{p.amount.toLocaleString('en-IN')} advance given
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
  };

  /** A man still to mark: his name and three buttons, nothing else. */
  const MARK_TONE = {
    Present: 'border-green-300 text-green-800 hover:bg-green-50 active:bg-green-100',
    'Half-day': 'border-yellow-300 text-yellow-800 hover:bg-yellow-50 active:bg-yellow-100',
    Absent: 'border-red-200 text-red-700 hover:bg-red-50 active:bg-red-100',
  } as const;
  const renderTodo = (person: any, isMember = false) => (
    <div
      key={person.id}
      data-testid={'att-todo-' + person.id}
      className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 ${isMember ? 'pl-8 md:pl-16 bg-slate-50/40' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 shrink-0 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-semibold">
          {person.name.charAt(0)}
        </div>
        <div className="min-w-0">
          <div className="font-medium text-gray-900 truncate">{person.name}</div>
          <div className="text-sm text-gray-500 truncate">{workerLine(person)}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0">
        {(['Present', 'Half-day', 'Absent'] as const).map(s => (
          <button
            key={s}
            type="button"
            disabled={marking.has(person.id)}
            onClick={() => markFromTodo(person.id, s)}
            data-testid={'att-mark-' + s.toLowerCase() + '-' + person.id}
            // Dimmed, still tappable: the tap says why ("choose the site first").
            aria-disabled={!siteProjectId && needsSite(person)}
            className={`min-h-[40px] px-3 sm:px-5 rounded-md border bg-white text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${MARK_TONE[s]} ${!siteProjectId && needsSite(person) ? 'opacity-40' : ''}`}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );

  /** A man whose day is already at another site: shown so a wrong site can be fixed. */
  const renderElsewhere = (person: any) => {
    const r = otherSiteRecordOf(person.id);
    if (!r) return null;
    return (
      <div key={person.id} data-testid={'att-elsewhere-' + person.id} className="px-4 py-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-gray-900 truncate">{person.name}</div>
          <div className="text-sm text-gray-500 truncate">{r.status} at {siteName(r.projectId)}</div>
        </div>
        <div className="shrink-0 flex flex-col sm:flex-row gap-2">
          {/* He worked part of the day at each (27 Nov 2026): the day is split, the pay is not. */}
          {r.projectId && r.status !== 'Absent' && !paidByJob(person) && (
            <button
              type="button"
              onClick={() => changeParts(r, withSite(partsOf(r), siteProjectId))}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] rounded-md border border-accent/40 bg-accent-pale text-sm font-medium text-accent-ink hover:bg-accent/10"
              data-testid={'att-also-here-' + person.id}
            >
              Also here (split the day)
            </button>
          )}
          <button
            type="button"
            onClick={() => handleStatusChange(person.id, r.status)}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <ArrowRightLeft className="w-4 h-4" /> Move here
          </button>
        </div>
      </div>
    );
  };

  /** Men who came with a head and have no name in the system - a box per man. */
  const renderHelpers = (head: any) => {
    const rec = recordOf(head.id);
    if (!rec || (rec.status !== 'Present' && rec.status !== 'Half-day') || paidByJob(head)) return null;
    const h = rec.unnamedHelpers;
    const count = h?.count || 0;
    const fallback = h?.rate || head.dailyWage || 0;
    const amountAt = (i: number) => (h?.amounts && h.amounts.length ? (h.amounts[i] ?? fallback) : fallback);
    const total = helperTotal(rec);
    return (
      <div className="px-4 pb-3 pl-8 md:pl-16">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="flex items-center text-sm font-medium text-gray-600 mb-1">
              Other helpers with {head.name}
              <InfoTip>Men who came with him and are not entered by name. Type how many, then what each one is paid today.</InfoTip>
            </label>
            <input
              type="number"
              min="0"
              defaultValue={count || ''}
              key={`hc-${head.id}-${selectedDate}-${count}`}
              onBlur={e => handleHelpersChange(head.id, 'count', e.target.value)}
              className="w-24 border border-gray-300 rounded p-1.5 text-sm"
              placeholder="0"
            />
          </div>
        </div>
        {count > 0 && (
          <div className="mt-2 flex flex-wrap items-end gap-3">
            {Array.from({ length: count }, (_, i) => (
              <div key={`ha-${head.id}-${selectedDate}-${i}`}>
                <label className="block text-xs font-medium text-gray-500 mb-1">Helper {i + 1} (₹)</label>
                <input
                  type="number"
                  min="0"
                  defaultValue={amountAt(i) || ''}
                  key={`hav-${head.id}-${selectedDate}-${i}-${amountAt(i)}`}
                  onBlur={e => handleHelpersChange(head.id, 'amount', e.target.value, i)}
                  className="w-24 border border-gray-300 rounded p-1.5 text-sm"
                  placeholder={fallback ? String(fallback) : '600'}
                />
              </div>
            ))}
            <div className="text-sm text-gray-700 pb-2">
              {count} {count === 1 ? 'helper' : 'helpers'} = <strong className="text-gray-900">₹{total.toLocaleString('en-IN')}</strong>
            </div>
            {total === 0 && (
              <span className="flex items-center gap-1 text-xs text-amber-700 pb-2">
                <AlertTriangle className="w-3.5 h-3.5" /> no amount typed — these men would count as free
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  /** One list laid out by team: the head's group header, him, his helpers, his men. */
  const renderList = (list: typeof dayPaidPeople, row: (p: any, isMember?: boolean) => React.ReactNode) => {
    const { teams, loners } = grouped(list);
    return (
      <>
        {teams.map(({ head, headListed, men }) => (
          <div key={head.id} className="border-b-4 border-slate-100">
            <div className="px-4 py-2 flex items-center justify-between gap-3 bg-navy-50/60">
              <span className="text-sm font-semibold text-navy-900">{head.name}&rsquo;s team</span>
              {view === 'done' && (
                <span className="text-xs text-navy-800 whitespace-nowrap">
                  {menWithHead(head.id)} {menWithHead(head.id) === 1 ? 'man' : 'men'}
                  {teamCost(head.id) > 0 && <> · ₹{teamCost(head.id).toLocaleString('en-IN')}</>}
                </span>
              )}
            </div>
            {headListed && row(head)}
            {headListed && view === 'done' && renderHelpers(head)}
            {men.map(m => row(m, true))}
          </div>
        ))}
        {loners.map(p => row(p))}
      </>
    );
  };

  // The day as counted at this site, for the line above the Marked list.
  const doneRecords = donePeople.map(w => recordOf(w.id)!).filter(Boolean);
  const doneSummary = {
    present: doneRecords.filter(r => r.status === 'Present').length,
    half: doneRecords.filter(r => r.status === 'Half-day').length,
    absent: doneRecords.filter(r => r.status === 'Absent').length,
    wages: doneRecords.reduce((s, r) => s + dayEarnings(r), 0),
  };
  const todoShown = todoPeople.filter(matches);
  const doneShown = donePeople.filter(matches);
  const elsewhereShown = elsewherePeople.filter(matches);

  return (
    <div className="space-y-4 sm:space-y-6 pb-24">
      <PageTitle
        title="Attendance"
        actions={
          <BarAction
            icon={Calculator}
            label="Wages Owed"
            to="/attendance/wages"
            showLabel="always"
            title="See what each person is owed and pay them"
          />
        }
      />

      <Tabs
        fit
        label="Attendance"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'entry', label: 'Mark the day', icon: Calendar },
          { value: 'history', label: 'History', icon: History },
        ]}
      />

      {activeTab === 'entry' ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {/* Date Selector Header */}
          <div className="bg-slate-50 border-b border-gray-200 px-2 py-3 sm:p-4 flex items-center justify-between gap-2">
            <button
              onClick={() => handleDateChange(-1)}
              className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-600 shrink-0"
              title="Previous day"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center gap-1">
              <div className="text-slate-800 font-semibold text-base sm:text-lg">
                {isToday ? 'Today, ' : ''}{format(selectedDate, 'EEE d MMM yyyy')}
              </div>
              {/* Jump straight to any past date, rather than clicking back one day at a time. */}
              {/* Comfortably tappable - this gets used one-handed on a site. */}
              <input
                type="date"
                value={format(selectedDate, 'yyyy-MM-dd')}
                max={format(startOfDay(new Date()), 'yyyy-MM-dd')}
                onChange={e => e.target.value && setSelectedDate(startOfDay(new Date(e.target.value)).getTime())}
                className="text-sm border border-gray-300 rounded-md px-3 py-2 min-h-[40px] text-slate-600"
              />
            </div>

            <button
              onClick={() => handleDateChange(1)}
              className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-600 shrink-0"
              disabled={selectedDate >= startOfDay(new Date()).getTime()}
              title="Next day"
            >
              <ChevronRight className={`w-5 h-5 ${selectedDate >= startOfDay(new Date()).getTime() ? 'text-gray-300' : ''}`} />
            </button>
          </div>

          {/* Which site today's work is against */}
          <div className="px-3 sm:px-4 py-3 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center gap-2">
            <label htmlFor="attendance-site" className="text-sm font-medium text-gray-700 shrink-0">Site</label>
            <select
              id="attendance-site"
              value={siteProjectId}
              onChange={e => chooseSite(e.target.value)}
              className={`flex-1 min-w-0 border rounded-lg p-2.5 font-medium ${siteProjectId ? 'border-gray-300 text-gray-900' : 'border-amber-400 text-amber-800 bg-amber-50'}`}
              data-testid="attendance-site"
            >
              <option value="">No site (monthly staff only)</option>
              {openSites.map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
            {!siteProjectId ? (
              <span className="flex items-center gap-1 text-sm text-amber-700 shrink-0">
                <AlertTriangle className="w-4 h-4" />
                Choose a site — only monthly staff can be marked without one
              </span>
            ) : (
              <Link
                to={`/projects/${siteProjectId}?tab=labour`}
                className="inline-flex items-center gap-1.5 text-sm text-navy-700 hover:text-navy-900 shrink-0"
                data-testid="attendance-site-records"
              >
                <ClipboardList className="w-4 h-4" /> Labour records
              </Link>
            )}
          </div>

          {/* Not marked / Marked, then search. The counts are for the whole day, not the search. */}
          <div className="px-3 sm:px-4 pt-3 pb-3 border-b border-gray-200 space-y-3">
            <Segment
              label="Who to show"
              value={view}
              onChange={setView}
              options={[
                { value: 'todo', label: 'Not marked', count: todoPeople.length, testid: 'att-view-todo', countTestid: 'att-count-todo' },
                { value: 'done', label: 'Marked', count: donePeople.length, testid: 'att-view-done', countTestid: 'att-count-done' },
              ]}
            />
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name"
              ariaLabel="Search by name"
              testid="att-search"
            >
              <button
                type="button"
                onClick={() => setShowAddWorker(true)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
                title="Add a new worker"
                data-testid="att-add-worker"
              >
                <UserPlus className="w-4 h-4" /> <span className="hidden sm:inline">Add worker</span>
              </button>
            </SearchBox>
            {view === 'done' && doneRecords.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600" data-testid="att-done-summary">
                <span><strong className="text-green-700">{doneSummary.present}</strong> present</span>
                {doneSummary.half > 0 && <span><strong className="text-yellow-700">{doneSummary.half}</strong> half day</span>}
                {doneSummary.absent > 0 && <span><strong className="text-red-700">{doneSummary.absent}</strong> absent</span>}
                {doneSummary.wages > 0 && <span className="ml-auto font-semibold text-gray-900">{inr(doneSummary.wages)}</span>}
              </div>
            )}
          </div>

          {/* The list */}
          <div className="divide-y divide-gray-100" data-testid={'att-list-' + view}>
            {dayPaidPeople.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                No workers yet.{' '}
                <button type="button" onClick={() => setShowAddWorker(true)} className="text-navy-700 underline">Add the first one</button>.
              </div>
            ) : view === 'todo' ? (
              todoPeople.length === 0 ? (
                <div className="p-8 text-center" data-testid="att-all-marked">
                  <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
                  <p className="mt-2 font-semibold text-gray-900">Everyone is marked</p>
                  <button type="button" onClick={() => setView('done')} className="mt-1 text-sm text-navy-700 underline">See who is marked</button>
                </div>
              ) : todoShown.length === 0 ? (
                <div className="p-8 text-center text-gray-500">Nobody called &ldquo;{search.trim()}&rdquo; is left to mark.</div>
              ) : (
                renderList(todoShown, renderTodo)
              )
            ) : (
              <>
                {donePeople.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    Nobody is marked {selectedProject ? <>at <strong>{selectedProject.title}</strong> </> : ''}yet.
                  </div>
                ) : doneShown.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">Nobody called &ldquo;{search.trim()}&rdquo; is marked{selectedProject ? ' here' : ''}.</div>
                ) : (
                  renderList(doneShown, renderPerson)
                )}
                {elsewhereShown.length > 0 && (
                  <div data-testid="att-elsewhere">
                    <div className="px-4 py-2 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Marked at another site ({elsewhereShown.length})
                    </div>
                    <div className="divide-y divide-gray-100">{elsewhereShown.map(renderElsewhere)}</div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-4 border-b border-gray-200 grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={format(startDate, 'yyyy-MM-dd')}
                onChange={e => setStartDate(startOfDay(new Date(e.target.value)).getTime())}
                className="w-full border border-gray-300 rounded p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={format(endDate, 'yyyy-MM-dd')}
                onChange={e => setEndDate(startOfDay(new Date(e.target.value)).getTime())}
                className="w-full border border-gray-300 rounded p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Workforce Type</label>
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value as any)}
                className="w-full border border-gray-300 rounded p-2 text-sm"
              >
                <option value="All">All Types</option>
                <option value="Coolie">Coolie</option>
                <option value="Permanent Employee">Permanent Employee</option>
                <option value="Site Staff">Site Staff</option>
                <option value="Subcontractor">Subcontractor</option>
                <option value="Contractor">Contractor</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                className="w-full border border-gray-300 rounded p-2 text-sm"
              >
                <option value="All">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Half-day">Half-day</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="stack-table min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type / Trade</th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wages (₹)</th>
                  <th className="px-3 sm:px-6 py-3" />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-3 sm:px-6 py-4 text-center text-sm text-gray-500">Loading history...</td>
                  </tr>
                ) : filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 sm:px-6 py-4 text-center text-sm text-gray-500">No attendance records found for this period.</td>
                  </tr>
                ) : (
                  filteredHistory.map(record => {
                    const person = workforce.find(w => w.id === record.workforceId);
                    if (!person) return null;
                    return (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {format(record.date, 'MMM do, yyyy')}
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {person.name}
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {person.type} • {person.trade}
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            record.status === 'Present' ? 'bg-green-100 text-green-800' :
                            record.status === 'Half-day' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {record.status}
                          </span>
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {/* Total for the day, so an edited amount or added
                              overtime is actually visible here. */}
                          {(() => {
                            const wage = record.wagesEarned || 0;
                            const ot = record.overtimeAmount || 0;
                            if (wage + ot === 0) return <span className="text-gray-400">—</span>;
                            return (
                              <>
                                <span className="font-medium">₹{(wage + ot).toLocaleString('en-IN')}</span>
                                {ot > 0 && (
                                  <span className="block text-xs text-amber-700">
                                    ₹{wage.toLocaleString('en-IN')} + ₹{ot.toLocaleString('en-IN')} OT
                                  </span>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-right text-sm">
                          <button
                            onClick={() => handleClear(record)}
                            className="text-gray-500 hover:text-red-600 underline underline-offset-2"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* The mark just made, offered back - a wrong tap must not mean hunting him down. */}
      {undo && (
        <div
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md flex items-center gap-3 rounded-xl bg-gray-900 text-white px-4 py-3 shadow-lg"
          role="status"
          data-testid="att-undo-bar"
        >
          <span className="min-w-0 flex-1 truncate text-sm">
            <strong>{undo.name}</strong> · {undo.status}
          </span>
          <button type="button" onClick={handleUndo} className="shrink-0 text-sm font-semibold text-amber-300 hover:text-amber-200 px-2 py-1" data-testid="att-undo">
            Undo
          </button>
          <button type="button" onClick={() => setUndo(null)} className="shrink-0 p-1 text-gray-400 hover:text-white" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showAddWorker && <WorkforceModal onClose={() => setShowAddWorker(false)} />}

      {/* Give an advance */}
      {advanceTarget && (
        <SheetFrame size="sm">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Advance to {advanceTarget.name}</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Cash given on {format(selectedDate, 'dd MMM yyyy')} — this reduces what they're owed at settle-up.
              </p>
            </div>
            <div className="p-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
              <input
                type="number" min="0" autoFocus
                value={advanceAmount}
                onChange={e => setAdvanceAmount(e.target.value)}
                className="w-full border border-gray-300 rounded-md p-2 text-lg font-semibold"
                placeholder="e.g. 500"
              />
            </div>
            <div className="p-4 border-t border-gray-100 flex justify-end gap-3">
              <button
                onClick={() => setAdvanceTarget(null)}
                className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleGiveAdvance}
                disabled={savingAdvance}
                className="px-4 py-2 bg-amber-600 text-white rounded-md text-sm font-medium hover:bg-amber-700 disabled:opacity-50 inline-flex items-center gap-2"
              >
                {savingAdvance && <Loader2 className="w-4 h-4 animate-spin" />}
                Record Advance
              </button>
            </div>
        </SheetFrame>
      )}
    </div>
  );
}
