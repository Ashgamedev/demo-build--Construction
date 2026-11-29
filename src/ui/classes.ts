/**
 * Class strings shared by the screen parts and by pages that must make a Link or a raw
 * input look like one of them. Kept out of the .tsx files so fast refresh keeps working.
 */
import { clsx } from 'clsx';

/** The one look for a text box, number box, date box or drop-down. */
export const inputClass =
  'block w-full min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-[15px] text-gray-900 placeholder:text-gray-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:bg-gray-50 disabled:text-gray-500';

export type ButtonVariant = 'primary' | 'outline' | 'text' | 'danger' | 'dark';

/** The classes for a button, for when a Link must look like one. */
export function buttonClass(variant: ButtonVariant = 'primary', size: 'md' | 'sm' = 'md', block = false) {
  return clsx(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
    size === 'md' ? 'min-h-[44px] px-4 text-[15px]' : 'min-h-[36px] px-3 text-[14px]',
    block && 'w-full',
    {
      primary: 'bg-accent text-white hover:bg-accent-ink',
      dark: 'bg-bar text-white hover:bg-navy-700',
      outline: 'border border-gray-300 bg-white text-accent-ink hover:bg-gray-50',
      text: 'text-accent-ink hover:bg-accent-pale',
      danger: 'bg-red-700 text-white hover:bg-red-800',
    }[variant],
  );
}
