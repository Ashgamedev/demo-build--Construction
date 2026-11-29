/** Where a page's title goes: the frame's top bar provides this (see PageTitle.tsx). */
import { createContext } from 'react';

export interface TitleClaim {
  /** Where the bar's Back arrow goes when the page was opened directly (no history). */
  backTo?: string;
  /** Let the page use the full width (the labour sheet, wide reports). */
  wide?: boolean;
}

export interface TitleSlot {
  host: HTMLElement | null;
  claim: (c: TitleClaim) => () => void;
}

export const TitleSlotContext = createContext<TitleSlot | null>(null);
