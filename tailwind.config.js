/** @type {import('tailwindcss').Config} */

// The Shree Radhe-style look (UPGRADES 23) in the DEMO brand's colours - Thiran Builders &
// Developers, an INVENTED company (brand/mark.svg: a navy roof over an amber T).
// Ashwath chose the direction on 29 Nov 2026: the top bar and side menu in the logo's navy,
// buttons in a lighter navy-blue of the same family, and the logo's amber for highlights
// (the open menu item, badges). Amber is never a button colour - white text on it is unreadable.
//
// Neutral greys: Tailwind's slate (leans slightly blue, sits with the navy). gray-* gets the
// same scale, so the two greys the cloned screens mix stop clashing.
const neutral = {
  50: '#f8fafc',
  100: '#f1f5f9',
  200: '#e2e8f0',
  300: '#cbd5e1',
  400: '#94a3b8',
  500: '#64748b',
  600: '#475569',
  700: '#334155',
  800: '#1e293b',
  900: '#0f172a',
  950: '#020617',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // `navy-600` #12324F is the logo tile's navy (bar, side menu, headings).
        // `brand-500` #1D5D93 is the buttons' navy-blue, a lighter step of the same hue
        // (white text on it: 6.9:1). Both are also in the three PDFs (checklist I12).
        brand: {
          50: '#edf4fa',
          100: '#d6e6f3',
          400: '#4a86b8',
          500: '#1d5d93',
          600: '#184d7a',
          900: '#0d2a44',
        },
        navy: {
          50: '#eef3f8',
          100: '#d5e1ec',
          200: '#abc2d8',
          300: '#7b9cbd',
          400: '#4a759e',
          500: '#275380',
          600: '#12324f',
          700: '#0e273e',
          800: '#0a1c2d',
          900: '#06121d',
        },
        // The logo's amber - highlights only (open menu item, badges, the Work done bar is accent).
        highlight: '#f2a33a',
        // Tailwind's `blue` re-pointed at the demo's navy-blue. Only the demo's OWN pages
        // (quotations, agreements, leads, case studies, plans) use blue-*; Alpha's screens use
        // the roles below. So their bg-blue-600 buttons come out in the demo's button colour
        // with no edit to those pages (checked 29 Nov 2026: no other file uses blue-*).
        blue: {
          50: '#edf4fa',
          100: '#d6e6f3',
          200: '#b3cfe6',
          300: '#86b0d4',
          400: '#4a86b8',
          500: '#2a6ca3',
          600: '#1d5d93',
          700: '#184d7a',
          800: '#133d61',
          900: '#0d2a44',
        },
        // The redesign's roles (Green Valley REDESIGN-PLAN.md section 2), in the demo's colours.
        bar: '#12324f', //            top bar, side menu, chosen chip / segment
        accent: {
          DEFAULT: '#1d5d93', //      main button, floating button, tab underline (white text)
          ink: '#184d7a', //          accent words and links on white
          pale: '#edf4fa', //         pale tint behind accent icons
        },
        ground: '#f5f7fa', //         the page behind the cards
        line: '#e2e8f0', //           card borders and row dividers
        muted: '#64748b', //          small secondary text (4.8:1 on white)
        gray: neutral,
        slate: neutral,
      },
      boxShadow: {
        sm: '0 1px 3px 0 rgba(18, 50, 79, 0.06)',
        DEFAULT: '0 2px 7px 0 rgba(18, 50, 79, 0.07)',
        card: '0 2px 7px 0 rgba(18, 50, 79, 0.06)',
        tile: '0 3px 9px 0 rgba(18, 50, 79, 0.08)',
      },
      borderRadius: {
        lg: '10px',
        xl: '12px',
        '2xl': '16px',
      },
    },
  },
  plugins: [],
}
