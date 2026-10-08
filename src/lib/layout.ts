/**
 * The editor | live-preview split used by the quotation and agreement builders.
 *
 * It used to be `lg:grid-cols-2` - two EQUAL halves from 1024px of SCREEN width.
 * That rule knows the screen, not how much room the form actually gets, so on a
 * laptop at 1280-1366px (or a 1920 screen with Windows set to 125-150%) the form
 * half came out 330-500px wide and everything in it was crushed - the column
 * name boxes on the letter-pad table measured 8px at 1024 and 38px at 1280,
 * against 358px on a 1920 screen. Found on the client's own laptop, 8 Oct 2026.
 *
 * Now the two sit side by side only from 1280px, and the editor can never be
 * narrower than 560px there - the preview gives way first. Below 1280 the screen
 * shows one at a time with Editor / Live Preview tabs.
 */
export const EDITOR_PREVIEW_SPLIT =
  'grid grid-cols-1 xl:grid-cols-[minmax(560px,1fr)_minmax(320px,1fr)] gap-6';
