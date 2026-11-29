/**
 * The frame around every existing pop-up form (REDESIGN-PLAN.md P5): on a phone it is a sheet
 * that rises from the bottom - full width, rounded top, a grab handle, scrolls inside, clear of
 * the phone's home bar; on a computer it is the centred box it always was. The form inside is
 * untouched: same fields, same buttons, same way of closing. The page behind does not scroll
 * while it is open.
 *
 *   <SheetFrame size="md" panelClassName="p-4 sm:p-6"> ...the form... </SheetFrame>
 *
 * New pop-ups use <Sheet> (title, body and footer laid out for you); this is for the forms
 * that already had their own layout.
 */
import { useEffect, type ReactNode, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';

const WIDTH = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl', '2xl': 'sm:max-w-3xl' } as const;

export function SheetFrame({
  children,
  size = 'md',
  panelClassName,
  onBackdrop,
  layer = 'z-50',
  testid,
}: {
  children: ReactNode;
  size?: keyof typeof WIDTH;
  /** The form's own padding / layout classes (e.g. "p-4 sm:p-6", "flex flex-col"). */
  panelClassName?: string;
  /** Only when the form closed on a backdrop tap before - it is not added to forms that did not. */
  onBackdrop?: () => void;
  /** Stacking: a confirm box over another pop-up uses z-[60]. */
  layer?: string;
  testid?: string;
}) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const column = /\bflex-col\b/.test(panelClassName || '');
  const stop = (e: MouseEvent) => e.stopPropagation();

  return createPortal(
    <div
      className={clsx('fixed inset-0 flex items-end justify-center bg-[#06121d]/55 sm:items-center sm:p-4', layer)}
      onClick={(e) => {
        e.stopPropagation();
        if (onBackdrop && e.target === e.currentTarget) onBackdrop();
      }}
      data-testid={testid}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={stop}
        className={clsx(
          'relative w-full max-h-[92dvh] rounded-t-2xl bg-white shadow-2xl sm:rounded-xl',
          'pb-[env(safe-area-inset-bottom)]',
          column ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overscroll-contain',
          WIDTH[size],
          panelClassName,
        )}
      >
        {/* The grab handle sits on the top edge, above whatever padding the form has. */}
        <span
          className="pointer-events-none absolute left-1/2 top-1.5 z-10 h-1 w-10 -translate-x-1/2 rounded-full bg-gray-300 sm:hidden"
          aria-hidden="true"
        />
        {children}
      </div>
    </div>,
    document.body,
  );
}
