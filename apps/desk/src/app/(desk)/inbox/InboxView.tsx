'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';

import { PageHeading } from '@/components/DeskShell';
import { Icon } from '@/components/Icon';
import { ThreadRow } from '@/components/ThreadRow';
import { api } from '@/lib/api';
import { CHANNELS, CHANNEL_NAME } from '@/lib/inbox';
import type { Channel, ThreadSummary } from '@/lib/types';
import { useDebounced } from '@/lib/useDebounced';
import { usePolling } from '@/lib/usePolling';

import { ChannelsDialog } from './ChannelsDialog';
import { ThreadPanel } from './ThreadPanel';

export function InboxView() {
  const params = useSearchParams();
  const selected = Number(params.get('thread')) || null;
  const [channel, setChannel] = useState<'' | Channel>('');
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 250);
  const [channelsOpen, setChannelsOpen] = useState(false);
  // Unsent text per conversation: survives polling and switching between conversations.
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const { data: threads, error, setData } = usePolling<ThreadSummary[]>(
    (signal) => {
      const search = new URLSearchParams();
      if (channel) search.set('channel', channel);
      if (q) search.set('q', q);
      return api(`staff/inbox/threads?${search}`, { signal });
    },
    8000,
    `${channel}|${q}`,
  );

  const onSummary = useCallback(
    (summary: ThreadSummary) => setData((list) => list?.map((t) => (t.id === summary.id ? summary : t)) ?? list),
    [setData],
  );
  const onDraft = useCallback((id: number, text: string) => setDrafts((d) => ({ ...d, [id]: text })), []);
  const filtered = Boolean(channel || q);

  return (
    <>
      <PageHeading
        kicker="Guest messages"
        title="Inbox"
        side={
          <button type="button" className="outline" onClick={() => setChannelsOpen(true)}>
            <Icon name="plug" />
            Channels
          </button>
        }
      />
      {error ? <p className="banner">Cannot reach the inbox server. Showing the last loaded conversations; retrying…</p> : null}
      <div className="inboxlayout">
        <section className="panel" aria-labelledby="conversations-title">
          <div className="panelhead">
            <h2 id="conversations-title">Conversations</h2>
            <span className="count">{threads?.length ?? '–'}</span>
          </div>
          <div className="tools">
            <label className="search">
              <Icon name="search" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search messages" aria-label="Search messages" />
            </label>
            <label className="selectwrap">
              <select value={channel} onChange={(e) => setChannel(e.target.value as '' | Channel)} aria-label="Channel">
                <option value="">All channels</option>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_NAME[c]}
                  </option>
                ))}
              </select>
              <Icon name="down" />
            </label>
          </div>
          <nav aria-label="Conversations">
            {threads === null ? (
              <p className="empty">Loading conversations…</p>
            ) : threads.length === 0 ? (
              <p className="empty">
                {filtered
                  ? 'No conversations match.'
                  : 'No guest messages yet. Conversations appear here when a connected channel receives one. Channels shows what each one needs.'}
              </p>
            ) : (
              threads.map((t) => <ThreadRow key={t.id} thread={t} className="thread" current={t.id === selected} replace />)
            )}
          </nav>
        </section>
        {selected ? (
          <ThreadPanel key={selected} threadId={selected} draft={drafts[selected] ?? ''} onDraft={onDraft} onSummary={onSummary} />
        ) : (
          <section className="panel conversation" aria-labelledby="thread-title">
            <div className="panelhead">
              <h2 id="thread-title">Message thread</h2>
            </div>
            <p className="empty">Select a conversation to read its messages.</p>
          </section>
        )}
      </div>
      <ChannelsDialog open={channelsOpen} onClose={() => setChannelsOpen(false)} />
    </>
  );
}
