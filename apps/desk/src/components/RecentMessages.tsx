'use client';

import Link from 'next/link';

import { api } from '@/lib/api';
import type { ThreadSummary } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

import { ThreadRow } from './ThreadRow';

export function RecentMessages() {
  const { data } = usePolling<ThreadSummary[]>((signal) => api('staff/inbox/threads?limit=3', { signal }), 15000, 'recent');
  return (
    <section className="panel inboxstrip" aria-labelledby="recent-title">
      <div className="panelhead">
        <h2 id="recent-title">Recent messages</h2>
        <div className="headright">
          <Link className="smallbtn" href="/inbox">
            Open inbox
          </Link>
        </div>
      </div>
      {!data || data.length === 0 ? (
        <p className="empty">No guest messages yet.</p>
      ) : (
        data.map((t) => <ThreadRow key={t.id} thread={t} className="previewthread" />)
      )}
    </section>
  );
}
