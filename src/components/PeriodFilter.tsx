import { PERIOD_CHIPS, type Period } from '../lib/period';

/** Quick date chips plus "Pick dates" (two date boxes). See lib/period.ts. */
export function PeriodFilter({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dates">
        {PERIOD_CHIPS.map((c) => (
          <button
            key={c.preset}
            type="button"
            onClick={() => onChange({ ...value, preset: c.preset })}
            aria-pressed={value.preset === c.preset}
            data-testid={'period-' + c.preset}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${value.preset === c.preset ? 'bg-navy-600 text-white border-navy-600' : 'bg-white text-gray-700 border-gray-300 hover:border-navy-400'}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      {value.preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-gray-500">
            From
            <input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className="block mt-1 border border-gray-300 rounded-md px-2.5 py-2 text-sm text-gray-900" data-testid="period-from" />
          </label>
          <label className="text-xs text-gray-500">
            To
            <input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className="block mt-1 border border-gray-300 rounded-md px-2.5 py-2 text-sm text-gray-900" data-testid="period-to" />
          </label>
        </div>
      )}
    </div>
  );
}
