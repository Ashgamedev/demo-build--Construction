import { useState } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import { SheetFrame } from '../ui/SheetFrame';

interface Props {
  /** Called with the reason the user typed. Should perform the void. */
  onVoid: (reason: string) => Promise<void>;
  /** Short description of what is being voided, shown in the confirm dialog. */
  what: string;
  /** Optional compact style for use inside tight rows. */
  compact?: boolean;
}

/**
 * "Delete" on screen (19 Nov 2026 - "Void" meant nothing to the client). Underneath
 * it is still a VOID: the entry stops counting everywhere but stays on record,
 * marked deleted, with the reason typed here.
 * This is the shared control: a button that asks for a reason before voiding,
 * so there is always a record of why a figure was corrected.
 */
export function VoidButton({ onVoid, what, compact }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!reason.trim()) return;
    setBusy(true);
    try {
      await onVoid(reason.trim());
      setOpen(false);
      setReason('');
    } catch (e: any) {
      alert(`Could not void: ${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className={
          compact
            ? 'inline-flex items-center gap-1 text-red-600 hover:text-red-800 text-xs font-medium'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 text-sm font-medium'
        }
        title="Delete this entry (every total is corrected; it stays on record as deleted)"
      >
        <Trash2 className="w-4 h-4" /> Delete
      </button>

      {open && (
        <SheetFrame size="sm" panelClassName="p-5" layer="z-[60]">
            <h3 className="text-lg font-bold text-gray-900">Delete this entry?</h3>
            <p className="text-sm text-gray-500 mt-1">{what}</p>
            <p className="text-sm text-gray-600 mt-2">
              It stops counting in every total. It stays in the records marked &ldquo;deleted&rdquo;, with your reason.
            </p>
            <label className="block text-sm font-medium text-gray-700 mt-4">Reason</label>
            <input
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Wrong amount entered"
              className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm"
              onKeyDown={(e) => { if (e.key === 'Enter') confirm(); }}
            />
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setOpen(false)} className="px-3 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm">Cancel</button>
              <button
                onClick={confirm}
                disabled={busy || !reason.trim()}
                className="px-3 py-2 rounded bg-red-600 text-white text-sm font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Delete
              </button>
            </div>
        </SheetFrame>
      )}
    </>
  );
}
