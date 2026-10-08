import { FreeformColumn, FreeformRow } from '../types';
import { resolveColumnWidths, autoFitWidths, MIN_WIDTH } from '../lib/freeformTable';
import { ArrowLeft, ArrowRight, Plus, Trash2, Wand2 } from 'lucide-react';

/**
 * The letter-pad table editor — one copy, used by the free-form QUOTATION and
 * the free-form AGREEMENT, which until now each carried their own.
 *
 * What the client asked for (Oct 2026): he could type into the columns but not
 * shape them. A serial-number column was as wide as a date column because the
 * widths were fixed in code. So every column now carries its own controls —
 * widen it, narrow it, put a new one either side of it, move it along the row,
 * or let the table size itself from what is actually written in it.
 *
 * The editor table is laid out with the SAME widths the PDF will use, so the
 * proportions on screen are the proportions he gets on paper.
 */

const genId = () => Math.random().toString(36).substring(2, 9);

interface Props {
  columns: FreeformColumn[];
  rows: FreeformRow[];
  onColumnsChange: (next: FreeformColumn[]) => void;
  onRowsChange: (next: FreeformRow[]) => void;
}

export function FreeformTableEditor({ columns, rows, onColumnsChange, onRowsChange }: Props) {
  const widths = resolveColumnWidths(columns);
  const usingAuto = !columns.some(c => typeof c.width === 'number' && c.width > 0);

  const patchColumn = (id: string, patch: Partial<FreeformColumn>) =>
    onColumnsChange(columns.map(c => (c.id === id ? { ...c, ...patch } : c)));

  /** Drop a new column immediately beside an existing one. */
  const insertAt = (index: number) => {
    const next = [...columns];
    next.splice(index, 0, { id: genId(), name: 'New column', align: 'left' });
    onColumnsChange(next);
  };

  const move = (index: number, dir: -1 | 1) => {
    const to = index + dir;
    if (to < 0 || to >= columns.length) return;
    const next = [...columns];
    [next[index], next[to]] = [next[to], next[index]];
    onColumnsChange(next);
  };

  const remove = (col: FreeformColumn) => {
    // The cells of a deleted column are dropped too - leaving them behind would
    // quietly restore old values if a column of the same id ever came back.
    onColumnsChange(columns.filter(c => c.id !== col.id));
    onRowsChange(
      rows.map(r => {
        if (!r.cells || !(col.id in r.cells)) return r;
        const { [col.id]: _dropped, ...rest } = r.cells;
        return { ...r, cells: rest };
      }),
    );
  };

  /** Size every column from what is written in it, then let him adjust. */
  const autoFit = () => {
    const fitted = autoFitWidths(columns, rows);
    onColumnsChange(columns.map((c, i) => ({ ...c, width: fitted[i] })));
  };

  /** Back to the table sizing itself. */
  const clearWidths = () =>
    onColumnsChange(columns.map(({ width: _w, ...rest }) => rest));

  return (
    <div className="space-y-4">
      {/* ---- Column controls ---- */}
      <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-sm font-medium text-gray-700">Columns</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={autoFit}
              disabled={columns.length === 0}
              title="Size each column from what is written in it"
              className="inline-flex items-center gap-1 text-xs border border-blue-300 text-blue-700 bg-white rounded px-2 py-1 hover:bg-blue-100 disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5" /> Auto-fit widths
            </button>
            {!usingAuto && (
              <button
                type="button"
                onClick={clearWidths}
                title="Forget my widths and let the table size itself again"
                className="text-xs text-gray-600 underline hover:text-gray-900"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => insertAt(columns.length)}
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
            >
              <Plus className="w-4 h-4" /> Add column
            </button>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          {usingAuto
            ? 'Widths are automatic. Type a % on any column to set it yourself.'
            : 'You are setting the widths. Leave a box empty to let that column size itself.'}
        </p>

        {columns.length === 0 ? (
          <p className="text-xs text-gray-500">No columns yet — add one to start the table.</p>
        ) : (
          <div className="space-y-1.5">
            {columns.map((col, i) => (
              // flex-wrap + a minimum on the name: when the row is short of room the
              // controls drop to a second line. It used to squeeze the NAME instead,
              // down to 8px on a 1024px laptop - the column could not be renamed.
              <div key={col.id} className="flex flex-wrap items-center gap-1.5 bg-white border border-gray-200 rounded px-2 py-1.5">
                {/* order */}
                <button
                  type="button" onClick={() => move(i, -1)} disabled={i === 0}
                  title="Move this column left"
                  className="p-1 text-gray-500 hover:text-blue-700 disabled:opacity-30"
                ><ArrowLeft className="w-3.5 h-3.5" /></button>
                <button
                  type="button" onClick={() => move(i, 1)} disabled={i === columns.length - 1}
                  title="Move this column right"
                  className="p-1 text-gray-500 hover:text-blue-700 disabled:opacity-30"
                ><ArrowRight className="w-3.5 h-3.5" /></button>

                <input
                  type="text"
                  value={col.name}
                  onChange={e => patchColumn(col.id, { name: e.target.value })}
                  placeholder="Column name"
                  className="flex-1 min-w-[9rem] text-sm border-b border-gray-200 focus:border-blue-400 focus:outline-none px-1"
                />

                {/* everything after the name moves as ONE group, so a wrap never
                    strands a single button on its own line */}
                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                {/* width */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <input
                    type="number" min={MIN_WIDTH} max={95}
                    value={typeof col.width === 'number' ? col.width : ''}
                    placeholder="auto"
                    onChange={e => {
                      const raw = e.target.value;
                      patchColumn(col.id, { width: raw === '' ? undefined : Number(raw) });
                    }}
                    title="How much of the width this column takes. Empty = automatic."
                    className="w-16 border border-gray-300 rounded px-1 py-0.5 text-xs text-right"
                  />
                  <span className="text-[10px] text-gray-400">%</span>
                </div>

                {/* actual share, so the effect is visible even when automatic */}
                <span className="text-[10px] text-gray-400 w-10 text-right shrink-0" title="The share it actually gets">
                  {widths[i] ? `${widths[i].toFixed(0)}%` : ''}
                </span>

                <button
                  type="button"
                  onClick={() => patchColumn(col.id, { align: col.align === 'right' ? 'left' : 'right' })}
                  title="Line the text up left or right"
                  className="text-[10px] text-gray-600 border border-gray-200 rounded px-1.5 py-0.5 shrink-0"
                >{col.align === 'right' ? 'R' : 'L'}</button>

                <button
                  type="button" onClick={() => insertAt(i)}
                  title="Add a new column to the LEFT of this one"
                  className="text-[10px] text-blue-600 border border-blue-200 rounded px-1 py-0.5 shrink-0 hover:bg-blue-50"
                >+◀</button>
                <button
                  type="button" onClick={() => insertAt(i + 1)}
                  title="Add a new column to the RIGHT of this one"
                  className="text-[10px] text-blue-600 border border-blue-200 rounded px-1 py-0.5 shrink-0 hover:bg-blue-50"
                >▶+</button>

                <button
                  type="button" onClick={() => remove(col)}
                  title="Remove this column"
                  className="p-1 text-gray-400 hover:text-red-600 shrink-0"
                ><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---- The table itself, at the widths the PDF will use ---- */}
      <div className="overflow-x-auto">
        {/* Scroll only when there are genuinely too many columns to type into
            (~110px each). A flat 560px minimum cut off the third column of an
            ordinary three-column table on a small laptop. */}
        <table
          className="w-full text-sm border-collapse table-fixed"
          style={{ minWidth: `${columns.length * 110 + 34}px` }}
        >
          <colgroup>
            {columns.map((col, i) => (
              <col key={col.id} style={{ width: `${widths[i]}%` }} />
            ))}
            <col style={{ width: '34px' }} />
          </colgroup>
          <thead>
            <tr className="bg-gray-50 text-xs text-gray-500 uppercase">
              {columns.map(col => (
                <th key={col.id} className={`px-1 py-1 font-medium truncate ${col.align === 'right' ? 'text-right' : 'text-left'}`}>
                  {col.name}
                </th>
              ))}
              <th className="px-1 py-1"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                {columns.map(col => (
                  <td key={col.id} className="px-1 py-1 align-top">
                    <input
                      type="text"
                      value={row.cells?.[col.id] || ''}
                      onChange={e =>
                        onRowsChange(rows.map(r => (r.id === row.id ? { ...r, cells: { ...r.cells, [col.id]: e.target.value } } : r)))
                      }
                      className={`w-full border border-gray-300 rounded p-1 text-xs ${col.align === 'right' ? 'text-right' : ''}`}
                    />
                  </td>
                ))}
                <td className="px-1 py-1 text-center align-top">
                  <button
                    type="button"
                    onClick={() => onRowsChange(rows.filter(r => r.id !== row.id))}
                    title="Remove this row"
                    className="text-red-400 hover:text-red-600 text-xs"
                  >✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        onClick={() => onRowsChange([...rows, { id: genId(), cells: {} }])}
        className="text-xs text-blue-600 hover:text-blue-800"
      >+ Add row</button>
    </div>
  );
}
