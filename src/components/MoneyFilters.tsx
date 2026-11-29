import { format } from 'date-fns';
import { useVendorStore } from '../store/vendorStore';
import { useCustomerStore } from '../store/customerStore';
import { useWorkforceStore } from '../store/workforceStore';
import {
  groupsForType,
  isContractor,
  isCoolieStaff,
  type DatePreset,
  type MoneyFilterState,
  type MoneyType,
  type WhoGroup,
} from '../lib/moneyFilters';

// Re-exported so the two screens that use this keep one import site. Types only —
// a type re-export does not break fast refresh; the values live in ../lib/moneyFilters.
export type { MoneyType, WhoGroup, DatePreset, MoneyFilterState };

interface UIProps {
  value: MoneyFilterState;
  onChange: (next: MoneyFilterState) => void;
  /** Expense categories present in the data, for the Category dropdown. */
  categories: string[];
}

export function MoneyFilters({ value, onChange, categories }: UIProps) {
  const { workforce } = useWorkforceStore();
  const { vendors } = useVendorStore();
  const { customers } = useCustomerStore();

  const set = (patch: Partial<MoneyFilterState>) => onChange({ ...value, ...patch });

  const groups = groupsForType(value.type);

  const applyPreset = (preset: DatePreset) => {
    const now = new Date();
    // The phone's own day - toISOString is UTC and gave "yesterday" before 05:30 (F8).
    const fmt = (d: Date) => format(d, 'yyyy-MM-dd');
    const startOfWeek = () => { const d = new Date(now); d.setDate(d.getDate() - d.getDay()); return d; };
    if (preset === 'week') set({ preset, from: fmt(startOfWeek()), to: fmt(now) });
    else if (preset === 'month') set({ preset, from: fmt(new Date(now.getFullYear(), now.getMonth(), 1)), to: fmt(now) });
    else if (preset === 'year') set({ preset, from: fmt(new Date(now.getFullYear(), 0, 1)), to: fmt(now) });
    else if (preset === 'all') set({ preset, from: '', to: '' });
    else set({ preset });
  };

  const setType = (type: MoneyType) => {
    // Reset who/category so they can't contradict the new type.
    const validGroup = groupsForType(type).some((g) => g.value === value.whoGroup) ? value.whoGroup : '';
    set({ type, whoGroup: validGroup, partyId: validGroup === value.whoGroup ? value.partyId : '', category: type === 'income' ? '' : value.category });
  };

  const setGroup = (whoGroup: WhoGroup) => set({ whoGroup, partyId: '' });

  const peopleForGroup = (): { id: string; label: string }[] => {
    switch (value.whoGroup) {
      case 'coolie': return workforce.filter(isCoolieStaff).map((w) => ({ id: w.id, label: `${w.name} — ${w.type}` }));
      case 'contractor': return workforce.filter(isContractor).map((w) => ({ id: w.id, label: `${w.name} — ${w.type}` }));
      case 'vendor': return vendors.map((v) => ({ id: v.id, label: v.name }));
      case 'customer': return customers.map((c) => ({ id: c.id, label: c.name }));
      default: return [];
    }
  };

  const chip = (active: boolean) => `px-3 py-1.5 rounded-full text-sm font-medium border ${active ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:border-brand-400'}`;
  const sel = 'w-full border border-gray-300 rounded-md p-2.5 text-sm bg-white';
  const whoVerb = value.type === 'income' ? 'Received from' : value.type === 'expense' ? 'Paid to' : 'Paid to / received from';

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">Show</label>
        <div className="flex flex-wrap gap-2">
          <button className={chip(value.type === 'all')} onClick={() => setType('all')}>All money</button>
          <button className={chip(value.type === 'income')} onClick={() => setType('income')}>Income only</button>
          <button className={chip(value.type === 'expense')} onClick={() => setType('expense')}>Expense only</button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">When</label>
        <div className="flex flex-wrap gap-2">
          {(['all', 'week', 'month', 'year', 'custom'] as DatePreset[]).map((p) => (
            <button key={p} className={chip(value.preset === p)} onClick={() => applyPreset(p)}>
              {p === 'all' ? 'All time' : p === 'week' ? 'This week' : p === 'month' ? 'This month' : p === 'year' ? 'This year' : 'Custom'}
            </button>
          ))}
        </div>
        {value.preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 mt-2">
            <div><label className="block text-[11px] text-gray-400 mb-1">From</label><input type="date" value={value.from} onChange={(e) => set({ from: e.target.value })} className="border border-gray-300 rounded p-2 text-sm" /></div>
            <div><label className="block text-[11px] text-gray-400 mb-1">To</label><input type="date" value={value.to} onChange={(e) => set({ to: e.target.value })} className="border border-gray-300 rounded p-2 text-sm" /></div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Who — cascade: group first, then person */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1.5">{whoVerb}</label>
          <div className="grid grid-cols-2 gap-2">
            <select value={value.whoGroup} onChange={(e) => setGroup(e.target.value as WhoGroup)} className={sel}>
              <option value="">Anyone</option>
              {groups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
            <select value={value.partyId} onChange={(e) => set({ partyId: e.target.value })} className={sel} disabled={!value.whoGroup}>
              <option value="">{value.whoGroup ? 'Everyone in group' : 'Pick a group first'}</option>
              {peopleForGroup().map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
        </div>

        {/* Category — only meaningful for expenses */}
        {value.type !== 'income' && (
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Expense category</label>
            <select value={value.category} onChange={(e) => set({ category: e.target.value })} className={sel}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
