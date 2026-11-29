/**
 * The tinted circles behind icons (Home grid, tiles). Pale ground + deeper ink of the same
 * hue, each pair readable (ink on its own pale is above 4.5:1). "leaf" is the client's own accent
 * (the name comes from Green Valley, the reference copy; in the demo it is the buttons' navy-blue).
 */
export type Tone = 'leaf' | 'blue' | 'amber' | 'violet' | 'coral' | 'teal' | 'grey';

export const toneClass: Record<Tone, string> = {
  leaf: 'bg-accent-pale text-accent-ink',
  blue: 'bg-[#e1ecf4] text-[#36678c]',
  amber: 'bg-[#f6ead2] text-[#8a5d17]',
  violet: 'bg-[#ece3f3] text-[#74508c]',
  coral: 'bg-[#f6e1da] text-[#a4523c]',
  teal: 'bg-[#dbeeec] text-[#2a6f69]',
  grey: 'bg-gray-100 text-gray-600',
};
