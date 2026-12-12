import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';

import './tokens.css';
import './globals.css';

// DM Sans (SIL OFL, see ./fonts/OFL.txt), the "Desk Sans" face embedded in the reference desk.
const deskSans = localFont({
  src: [
    { path: './fonts/DMSans-400.woff', weight: '400', style: 'normal' },
    { path: './fonts/DMSans-700.woff', weight: '700', style: 'normal' },
  ],
  variable: '--font-desk-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nina’s | Restaurant Desk',
  description: 'Nina’s restaurant staff desk for orders, delivery pins and customer conversations.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#103529' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={deskSans.variable}>
      <body>{children}</body>
    </html>
  );
}
