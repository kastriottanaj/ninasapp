import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { DeskShell, Footer } from '@/components/DeskShell';

const API_ORIGIN = process.env.NINAS_API_ORIGIN ?? 'http://127.0.0.1:8000';

export const dynamic = 'force-dynamic';

// Second server-side check (after src/proxy.ts): staff HTML is only rendered for the administrator.
export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const cookieHeader = jar.getAll().map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ');
  let adminName = '';
  try {
    const response = await fetch(`${API_ORIGIN}/api/v1/staff/session`, {
      headers: { cookie: cookieHeader, accept: 'application/json' },
      cache: 'no-store',
    });
    if (response.ok) adminName = (await response.json()).display_name;
  } catch {
    // fall through to the redirect below
  }
  if (!adminName) redirect('/login');
  return (
    <DeskShell adminName={adminName}>
      {children}
      <Footer />
    </DeskShell>
  );
}
