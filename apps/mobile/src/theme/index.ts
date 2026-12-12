import { tokens } from './tokens';

export const c = tokens.color;
export const radius = tokens.radius;
export const gutter = tokens.space.gutter;

// Loaded in src/app/_layout.tsx. On Android a custom font must not be combined with fontWeight,
// so each weight is its own family.
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  serif: 'Gelasio_700Bold', // OFL stand-in for the Georgia used by the reference wordmark/receipt
  serifRegular: 'Gelasio_400Regular',
} as const;

export const HERO_BACKGROUND = '#13432B'; // sampled from the hero photo so the crop blends in
