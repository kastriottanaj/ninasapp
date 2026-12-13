'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { api } from '@/lib/api';
import { clearDemoReplies, sessionStore } from '@/lib/inbox';
import type { Overview } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

import { Icon } from './Icon';

type DeskContextValue = {
  overview: Overview | null;
  refreshOverview: () => void;
  toast: (message: string, tone?: 'info' | 'warn') => void;
  online: boolean;
};

const DeskContext = createContext<DeskContextValue>({
  overview: null,
  refreshOverview: () => {},
  toast: () => {},
  online: true,
});

export const useDesk = () => useContext(DeskContext);

const NAV = [
  { href: '/orders', label: 'Orders', icon: 'orders' },
  { href: '/map', label: 'Delivery map', icon: 'map' },
  { href: '/inbox', label: 'Inbox', icon: 'inbox' },
  { href: '/menu', label: 'Menu', icon: 'menu' },
] as const;

export function DeskShell({ children, adminName }: { children: React.ReactNode; adminName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: overview, error, refresh } = usePolling<Overview>((signal) => api('staff/overview', { signal }), 10000, 'overview');
  const [toastState, setToast] = useState<{ message: string; tone: 'info' | 'warn' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((message: string, tone: 'info' | 'warn' = 'info') => {
    setToast({ message, tone });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const signOut = async () => {
    clearDemoReplies(sessionStore());
    try {
      await api('staff/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  };

  const unread = overview?.unread_conversations ?? 0;
  return (
    <DeskContext.Provider value={{ overview, refreshOverview: refresh, toast, online: !error }}>
      <header className="mast">
        <div className="mastinner">
          <Link className="brand" href="/orders" aria-label="Nina’s Restaurant Desk, orders">
            <span className="wordmark">NINA’S</span>
            <span className="brand-sub">
              Restaurant
              <br />
              Desk
            </span>
          </Link>
          <nav className="nav" aria-label="Workspace">
            {NAV.map((item) => {
              const on = pathname.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href} className={`navbtn${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
                  <Icon name={item.icon} />
                  {item.label}
                  {item.href === '/inbox' && unread > 0 ? (
                    <span className="navcount" aria-label={`${unread} unread`}>
                      {unread}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          <span className={`mode${error ? ' offline' : ''}`} title={adminName}>
            {error ? 'Reconnecting…' : 'Staff workspace'}
          </span>
          <button type="button" className="signout" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main id="main">{children}</main>
      <div className={`toast${toastState?.tone === 'warn' ? ' warn' : ''}`} role="status" aria-live="polite" hidden={!toastState}>
        {toastState?.message}
      </div>
    </DeskContext.Provider>
  );
}

export function PageHeading({ kicker, title, side }: { kicker: string; title: string; side?: React.ReactNode }) {
  return (
    <>
      <div className="kicker">{kicker}</div>
      <div className="titleline">
        <h1>{title}</h1>
        {side}
      </div>
    </>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Nina’s Restaurant Desk</span>
      <span>Orders, delivery pins &amp; guest messages</span>
    </footer>
  );
}
