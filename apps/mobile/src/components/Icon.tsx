import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { c } from '@/theme';

const paths = {
  pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z M12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  pinStem: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M12 11v10',
  chevron: 'm9 5 7 7-7 7',
  back: 'M19 12H5 M11 6l-6 6 6 6',
  search: 'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M15 15l5 5',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  home: 'M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z',
  menu: 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
  bag: 'M4 8h16v12H4z M9 8V6a3 3 0 0 1 6 0v2 M4 13h16',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3.5 2',
  crosshair: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  trash: 'M5 7h14 M10 7V5h4v2 M7 7l1 13h8l1-13',
  store: 'M4 10v10h16V10 M3 10l2-6h14l2 6 M3 10q2 4 4 0 2 4 5 0 2 4 5 0 2 4 4 0 M9 20v-5h5v5',
  alert: 'M12 3 2 20h20z M12 10v4 M12 17h.01',
  cash: 'M3 7h18v10H3z M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M6 10v4 M18 10v4',
  guest: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12.5l2.5 2.5L16 9.5',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, color = c.ink, strokeWidth = 1.8 }: { name: IconName; size?: number; color?: ColorValue; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path d={paths[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
