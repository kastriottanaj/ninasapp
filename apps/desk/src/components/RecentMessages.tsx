'use client';

import Link from 'next/link';

import { api } from '@/lib/api';
import { time } from '@/lib/format';
import { usePolling } from '@/lib/usePolling';

import { Icon } from './Icon';

type ThreadSummary = {
  id: number;
  channel: 'instagram' | 'whatsapp' | 'viber';
  display_name: string;
  last_message_preview: string;
  last_message_at: string | null;
  unread_count: number;
};

const CHANNEL = { instagram: 'Instagram', whatsapp: 'WhatsApp', viber: 'Viber' } as const;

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
        data.map((t) => (
          <Link key={t.id} className="previewthread" href={`/inbox?thread=${t.id}`}>
            <span className={`platform ${t.channel}`}>
              <Icon name={t.channel} />
            </span>
            <span className="threadtext">
              <strong>
                {t.display_name} <span className="channeltext">· {CHANNEL[t.channel]}</span>
              </strong>
              <small>{t.last_message_preview}</small>
            </span>
            {t.last_message_at ? <span className="timestamp">{time(t.last_message_at)}</span> : null}
            {t.unread_count > 0 ? <span className="unread" aria-label="Unread" /> : null}
          </Link>
        ))
      )}
    </section>
  );
}
