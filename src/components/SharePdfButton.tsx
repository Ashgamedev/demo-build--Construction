import { useState } from 'react';
import { Send } from 'lucide-react';
import { sharePdf } from '../lib/share';

/**
 * "Send on WhatsApp" for a document that is ALREADY built - the live preview's
 * own PDF. On an Android phone it opens the share sheet and picking WhatsApp
 * attaches the real PDF; on a computer, which usually cannot share files, it
 * saves the PDF and opens WhatsApp with a short line, and says so on screen.
 *
 * The file has to exist before the tap (UPGRADES #5, trap 1), which is why this
 * takes a ready Blob and is disabled until there is one.
 */
export function SharePdfButton({
  blob, fileName, text, phone, title, className = '',
}: {
  blob: Blob | null;
  fileName: string;
  text: string;
  phone?: string;
  title: string;
  className?: string;
}) {
  const [note, setNote] = useState('');

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={!blob}
        onClick={async () => {
          if (!blob) return;
          setNote('');
          const result = await sharePdf(blob, fileName, { text, phone, title });
          if (result.how === 'downloaded') setNote(result.note);
        }}
        title={blob ? 'Send this PDF itself on WhatsApp' : 'Waiting for the PDF to finish building'}
        className={`inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        <Send className="w-4 h-4" /> Send on WhatsApp
      </button>
      {note && <span className="mt-1 max-w-xs text-xs text-sky-800 text-right">{note}</span>}
    </span>
  );
}
