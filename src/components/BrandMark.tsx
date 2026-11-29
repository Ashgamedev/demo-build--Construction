/**
 * The company logo — ONE place, used by the sidebar, the header and the login page.
 *
 * Why it exists: every clone of this codebase drew a coloured square with the
 * company's initials in it, because no client logo was ever wired in. A made-up
 * initials tile looks like a placeholder to the owner and to anyone he shows the
 * system to.
 *
 * DEMO: `public/images/logo-mark.png` is the INVENTED Thiran Builders & Developers logo
 * (navy roof over an amber T, drawn in brand/mark.svg - not a real company). The app's colours
 * and the three PDF colour constants come from it: navy #12324F, amber #F2A33A.
 *
 * The monogram stays only as the fallback for an install with no logo, and for a
 * company that renames itself in Settings — the tile then follows the name rather
 * than showing a stale image of another business.
 *
 * Pattern adopted from JB Builders (21 Sep 2026), `_core/CHECKLIST.md` I8.
 */
import { useBrand } from '../lib/brand';
import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';

/** The client's logo, served from `public/`. Empty string = no logo, use the monogram. */
export const BRAND_LOGO_URL = '/images/logo-mark.png';

interface Props {
  /** Tailwind size classes for the tile, e.g. "h-10 w-10". */
  className?: string;
  /** Text size class for the monogram fallback. */
  textClassName?: string;
  /** White plate behind the logo. Off on dark backgrounds, where the logo reads as-is. */
  plate?: boolean;
}

export function BrandMark({ className = 'h-10 w-10', textClassName = 'text-lg', plate = false }: Props) {
  const brand = useBrand();
  const showLogo = BRAND_LOGO_URL && brand.name === DEFAULT_COMPANY_NAME;

  if (showLogo) {
    return (
      <div
        className={`${className} shrink-0 flex items-center justify-center overflow-hidden ${
          plate ? 'rounded-md bg-white border border-gray-200 p-0.5' : ''
        }`}
      >
        <img src={BRAND_LOGO_URL} alt={`${brand.name} logo`} className="h-full w-full object-contain" />
      </div>
    );
  }

  return (
    <div
      className={`${className} ${textClassName} rounded-md bg-brand-600 text-white flex items-center justify-center font-extrabold tracking-tight shrink-0`}
    >
      {brand.monogram}
    </div>
  );
}
