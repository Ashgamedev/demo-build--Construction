/**
 * A small "?" beside a figure or a heading. Tap it (phone) or point at it
 * (computer) and the explanation opens; tap anywhere else and it closes.
 *
 * Why (Ashwath, 19 Nov 2026): screens were "clunking the entire page with
 * unnecessary wordings" in small grey text the owner could not read. The
 * explanation is still there for whoever wants it - one tap away, not in the way.
 * Hover alone is not enough: a phone has no hover, so it opens on tap too.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function InfoTip({ children, label = 'What is this?' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  // Which side the bubble opens to, so it never runs off a 375 px screen.
  const [side, setSide] = useState<'left' | 'right'>('left');
  const ref = useRef<HTMLSpanElement>(null);
  const show = (next: boolean) => {
    if (next && ref.current) {
      const r = ref.current.getBoundingClientRect();
      setSide(r.left > window.innerWidth / 2 ? 'right' : 'left');
    }
    setOpen(next);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <span
      ref={ref}
      className="relative inline-flex align-middle"
      onMouseEnter={() => show(true)}
      onMouseLeave={() => show(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); show(!open); }}
        className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-gray-300 bg-white text-[11px] font-bold leading-none text-gray-500 hover:border-navy-400 hover:text-navy-700"
      >
        ?
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute ${side === 'right' ? 'right-0' : 'left-0'} top-full z-50 mt-1.5 w-64 max-w-[80vw] rounded-lg bg-gray-900 px-3 py-2 text-left text-[13px] font-normal normal-case leading-snug tracking-normal text-white shadow-lg`}
        >
          {children}
        </span>
      )}
    </span>
  );
}
