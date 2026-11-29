/** Writes src/lib/brandLogo.ts (the PDF letterhead logo) from public/images/logo-letterhead.png.
 *  The demo brand is invented (brand/*.svg); re-run after redrawing the logo. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const b = fs.readFileSync(path.join(root, 'public/images/logo-letterhead.png'));
const out = `/**
 * The demo brand's logo as a data URI, for the PDF letterheads (receipt, labour sheet, shop
 * statement). GENERATED from public/images/logo-letterhead.png (drawn from brand/mark-transparent.svg -
 * Thiran Builders & Developers is an INVENTED brand). Regenerate with:
 *   node scripts/gen-brand-logo.cjs
 */
export const BRAND_LOGO_DATA_URI =
  'data:image/png;base64,${b.toString('base64')}';

/** Pixel size of the image above - the PDFs keep its proportions. */
export const BRAND_LOGO_W = ${b.readUInt32BE(16)};
export const BRAND_LOGO_H = ${b.readUInt32BE(20)};
`;
fs.writeFileSync(path.join(root, 'src/lib/brandLogo.ts'), out);
console.log('wrote src/lib/brandLogo.ts', b.length, 'bytes');
