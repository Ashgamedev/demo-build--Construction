/**
 * ONE source of truth for the company's name and monogram on screen.
 *
 * Why this file exists: the name was hardcoded in eight separate places - the
 * header (twice), the sidebar, the login page, the settings store default and
 * five PDF footers - plus the monogram tile in three of them. So a clone of this
 * codebase showed the PREVIOUS client's name and initials everywhere until
 * somebody found and edited all eleven strings.
 *
 * The constants live in `companyDefaults.ts`, NOT here, because the settings
 * store needs them too and importing them from here created a circular import
 * that blanked the production build. See that file for the full story.
 *
 * See `../components/pdf/Letterhead.tsx` for the paperwork half of the same fix.
 */
import { useCompanySettingsStore } from '../store/companySettingsStore';
import { DEFAULT_COMPANY_NAME, monogramOf } from './companyDefaults';

export { DEFAULT_COMPANY_NAME, monogramOf };

export interface Brand {
  /** As the owner typed it, e.g. "Alpha Engineering". */
  name: string;
  /** Upper-cased, for the sidebar and mobile header. */
  upper: string;
  /** Short letters for the square logo tile, e.g. "JVJ". */
  monogram: string;
}

export function useBrand(): Brand {
  const { settings } = useCompanySettingsStore();
  const name = settings?.name?.trim() || DEFAULT_COMPANY_NAME;
  return { name, upper: name.toUpperCase(), monogram: monogramOf(name) };
}
