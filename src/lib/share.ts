/**
 * ===========================================================================
 * SENDING A DOCUMENT ON WHATSAPP — the PDF itself, not a description of it.
 * ===========================================================================
 *
 * Ashwath, 2 Oct 2026, about every project that has a quotation or a bill:
 *
 *   "When they share the quotation through WhatsApp it's showing one or two
 *    lines of message instead of the quotation... it should share that specific
 *    PDF itself. And it's a big issue in a lot of other clients as well,
 *    because it's not developed properly."
 *
 * WHAT WAS WRONG, EXACTLY
 * The old code opened `https://wa.me/<number>?text=...`. That link is text-only
 * by design — it CANNOT carry a file. So the summary message was not a bug in
 * the wording, it was the whole mechanism. No amount of editing that text would
 * ever have attached the PDF.
 *
 * WHAT ACTUALLY WORKS
 * The Web Share API, level 2 — the native share sheet on an Android phone:
 *
 *     navigator.share({ files: [new File([pdf], name, {type:'application/pdf'})] })
 *
 * Picking WhatsApp from that sheet attaches the real PDF to the chat, exactly
 * as if he had attached it himself. No server, no upload, no public link to a
 * customer's prices.
 *
 * THREE TRAPS. Each one is a way this silently fails if you skip it; all three
 * were hit building this.
 *
 *  1. THE FILE MUST ALREADY EXIST WHEN THE BUTTON IS TAPPED. `navigator.share`
 *     demands a live user gesture. Building the PDF inside the click handler
 *     means fetching and embedding fonts first, and by the time that finishes
 *     the gesture has expired — the browser then refuses with
 *     "Must be handling a user gesture", which reads like a permissions
 *     problem and is not. So the caller prepares the PDF in advance (we build
 *     it when the Preview opens) and hands a ready Blob to `sharePdf`.
 *  2. CANCELLING IS NOT AN ERROR. Dismissing the share sheet throws
 *     `AbortError`. Treat it as a cancel, or every second quotation puts a red
 *     error on the shop's screen.
 *  3. THE FALLBACK MUST BE HONEST. A desktop browser usually cannot share
 *     files. Then we SAVE the PDF and open WhatsApp with a short note — and say
 *     so on screen, in one line. What must never happen again is a one-line
 *     message quietly going out *pretending* to be the quotation.
 *
 * This file deliberately imports nothing from this project, so it copies into
 * any other client's system as it stands. See ../../_core/UPGRADES.md.
 */

export type ShareHow = 'shared' | 'downloaded' | 'cancelled';

export interface ShareResult {
  how: ShareHow;
  /** A plain line to show the shop. Empty when the share simply worked. */
  note: string;
}

/** Can this browser attach a PDF to a share? Android Chrome: yes. Desktop: usually no. */
export function canSharePdfFile(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return false;
    // canShare needs a real File — an empty one is enough to ask the question.
    const probe = new File([new Blob([], { type: 'application/pdf' })], 'probe.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** Save a file to the phone or the computer. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked late: Safari reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** A wa.me link. An Indian 10-digit number gets its country code. */
export function whatsappLink(phone: string | undefined, text: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const to = digits ? (digits.length === 10 ? '91' + digits : digits) : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

export interface SharePdfOptions {
  /** The line that travels with the file. */
  text: string;
  /** Who it is for, so the fallback opens his chat rather than the contact list. */
  phone?: string;
  /** Shown as the share sheet's heading. */
  title?: string;
}

/**
 * Send `blob` as a PDF. Returns what actually happened, so the screen can say
 * so rather than leaving the shop guessing.
 *
 * ⚠ Call this straight from the tap, with the PDF already built (trap 1).
 */
export async function sharePdf(blob: Blob, filename: string, opts: SharePdfOptions): Promise<ShareResult> {
  const file = new File([blob], filename, { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: opts.title || filename, text: opts.text });
      return { how: 'shared', note: '' };
    } catch (e) {
      const name = (e as { name?: string })?.name;
      // Trap 2: he changed his mind. Not a failure, and not an error message.
      if (name === 'AbortError' || name === 'NotAllowedError') return { how: 'cancelled', note: '' };
      // Anything else: fall through to saving it, rather than losing the work.
    }
  }

  // Trap 3: no file sharing here. Save it, open the chat, and SAY so.
  downloadBlob(blob, filename);
  window.open(whatsappLink(opts.phone, opts.text), '_blank');
  return {
    how: 'downloaded',
    note: `This browser can't hand the file straight to WhatsApp, so ${filename} has been saved — attach it in the chat that just opened. On his phone it attaches by itself.`,
  };
}
