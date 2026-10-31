import { ReactElement, useEffect, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import { Loader2, AlertTriangle } from 'lucide-react';

/**
 * A live PDF preview that does NOT blink.
 *
 * The old screens used `<PDFViewer>`, which points one iframe at a brand-new
 * blob URL every time the document changes. The iframe therefore navigates: the
 * panel goes white, then redraws from page one. That is the flicker the client
 * has been complaining about for months, and no amount of debouncing removes it
 * - debouncing only changes how OFTEN it flashes.
 *
 * Three things are fixed here, which were three separate causes:
 *
 *  1. **It flashed on every rebuild.** Two iframes are kept, one visible and one
 *     hidden. A freshly built PDF is loaded into the hidden one and only becomes
 *     visible once it has finished rendering - a CSS swap, never a navigation on
 *     the iframe the user is looking at. The old page stays on screen until the
 *     new one is genuinely ready.
 *  2. **It rebuilt on every keystroke.** One debounce lives here, so every screen
 *     gets it rather than each remembering to add its own (the agreement screens
 *     had none at all).
 *  3. **It built the same PDF twice.** `PDFDownloadLink` built its own copy in
 *     parallel with the viewer. `onReady` hands out the blob URL this component
 *     already made, so the Download button can reuse it instead.
 *
 * **The caller must memoise `document`.** JSX creates a new element on every
 * render, so an unmemoised prop would look like a change and rebuild forever:
 *
 * ```tsx
 * const doc = useMemo(() => <QuotationPDF quotation={data} />, [data]);
 * <LivePdfPreview document={doc} />
 * ```
 */

type Slot = 'a' | 'b';

interface Props {
  /** MUST be memoised by the caller - see the note above. */
  document: ReactElement;
  /** How long to wait after the last edit before rebuilding. */
  debounceMs?: number;
  /** Receives the newest built PDF - its blob URL for a Download button, and the
   *  Blob itself so "Send on WhatsApp" can share the SAME file inside the tap
   *  (UPGRADES #5, trap 1: the file must already exist when the button is pressed). */
  onReady?: (url: string | null, blob?: Blob | null) => void;
  className?: string;
}

export function LivePdfPreview({ document: doc, debounceMs = 700, onReady, className = '' }: Props) {
  const [urls, setUrls] = useState<Record<Slot, string | null>>({ a: null, b: null });
  const [front, setFront] = useState<Slot>('a');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Bumped per edit, so a slow build from an older edit can be discarded. */
  const jobRef = useRef(0);
  const latestUrlRef = useRef<string | null>(null);
  const frontRef = useRef<Slot>('a');
  frontRef.current = front;
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const job = ++jobRef.current;
    const timer = setTimeout(() => {
      setBuilding(true);
      setError(null);
      pdf(doc)
        .toBlob()
        .then(blob => {
          if (job !== jobRef.current) return; // a newer edit has already won
          const url = URL.createObjectURL(blob);
          latestUrlRef.current = url;
          const back: Slot = frontRef.current === 'a' ? 'b' : 'a';
          setUrls(prev => {
            // Safe to release: the back slot is the hidden one, and the URL the
            // user is looking at is never this. Download/Send are handed the
            // replacement below before this runs.
            if (prev[back]) URL.revokeObjectURL(prev[back]!);
            return { ...prev, [back]: url };
          });
          // Hand the finished file out NOW, not when the iframe has painted it.
          // On a phone the preview is hidden (Android Chrome cannot show a PDF in
          // a page), so waiting for it to paint could leave Download and "Send on
          // WhatsApp" disabled forever - on the very device that shares.
          onReadyRef.current?.(url, blob);
        })
        .catch(e => {
          // Never swallow it - an error the owner can read is one he can send on.
          if (job === jobRef.current) setError(e?.message || String(e));
        })
        .finally(() => {
          if (job === jobRef.current) setBuilding(false);
        });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [doc, debounceMs]);

  // Release everything on the way out, and abandon any build still running.
  useEffect(() => () => {
    jobRef.current++;
    Object.values(urlsRef.current).forEach(u => u && URL.revokeObjectURL(u));
  }, []);

  /** The hidden PDF has finished rendering - show it. */
  const handleLoaded = (slot: Slot) => {
    if (slot === frontRef.current) return;
    if (!urls[slot] || urls[slot] !== latestUrlRef.current) return; // superseded
    setFront(slot);
  };

  const showPlaceholder = !urls[front];

  return (
    <div className={`relative w-full h-full bg-gray-50 ${className}`}>
      {(['a', 'b'] as Slot[]).map(slot => (
        urls[slot] ? (
          <iframe
            key={slot}
            // FitH: fit the page to the panel's width, so a narrow panel on a small
            // laptop shows the whole line instead of cutting off its right edge.
            src={`${urls[slot]}#view=FitH`}
            title={slot === front ? 'Document preview' : 'Document preview (loading)'}
            onLoad={() => handleLoaded(slot)}
            /* Deliberately NOT a fade. The incoming PDF is already fully
               rendered before it is shown, so a transition buys nothing - and
               a transition only advances while the browser is painting frames.
               In a background or throttled tab it would never finish, leaving
               the promoted preview stuck at opacity 0 and the panel looking
               blank: exactly the fault this component exists to remove. */
            style={{
              opacity: slot === front ? 1 : 0,
              visibility: slot === front ? 'visible' : 'hidden',
            }}
            className="absolute inset-0 w-full h-full border-0"
          />
        ) : null
      ))}

      {showPlaceholder && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span className="text-sm">Building the preview…</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-2 bg-white">
          <AlertTriangle className="w-6 h-6 text-red-600" />
          <p className="text-sm font-medium text-gray-900">The preview could not be built</p>
          <p className="text-xs text-red-700 max-w-sm break-words">{error}</p>
          <p className="text-xs text-gray-500">Your work is not lost — keep editing, or save and reopen.</p>
        </div>
      )}

      {/* A quiet marker while the next version renders out of sight. The page
          underneath stays put, which is the whole point. */}
      {building && !showPlaceholder && (
        <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-white/90 border border-gray-200 rounded-full px-2.5 py-1 text-xs text-gray-600 shadow-sm">
          <Loader2 className="w-3 h-3 animate-spin" />
          Updating…
        </div>
      )}
    </div>
  );
}
