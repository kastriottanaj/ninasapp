'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useDesk } from '@/components/DeskShell';
import { ChannelTile } from '@/components/ThreadRow';
import { ApiError, api } from '@/lib/api';
import { stamp } from '@/lib/format';
import { CHANNEL_NAME, type DemoReply, type MessageView, demoReplies, describeMessage, saveDemoReply, sessionStore } from '@/lib/inbox';
import type { ThreadDetail, ThreadSummary } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

type Props = {
  threadId: number;
  draft: string;
  onDraft: (threadId: number, text: string) => void;
  onSummary: (summary: ThreadSummary) => void;
};

type Item = { key: string; out: boolean; view: MessageView; at: string; edited: boolean; demo: boolean };

const summaryOf = (t: ThreadDetail): ThreadSummary => ({
  id: t.id,
  channel: t.channel,
  display_name: t.display_name,
  last_message_preview: t.last_message_preview,
  last_message_at: t.last_message_at,
  unread_count: t.unread_count,
  order_number: t.order_number,
  is_fixture: t.is_fixture,
});

export function ThreadPanel({ threadId, draft, onDraft, onSummary }: Props) {
  const { toast, refreshOverview } = useDesk();
  const { data, error, setData, refresh } = usePolling<ThreadDetail>(
    (signal) => api(`staff/inbox/threads/${threadId}`, { signal }),
    8000,
    `thread-${threadId}`,
  );
  const thread = data?.id === threadId ? data : null;
  const [replies, setReplies] = useState<DemoReply[]>(() => demoReplies(sessionStore(), threadId));
  const [orderInput, setOrderInput] = useState('');
  const [label, setLabel] = useState<string | null>(null); // non-null while renaming
  const [busy, setBusy] = useState(false);

  // Reading marks the conversation read, but only through the newest message on screen.
  const newest = thread?.messages.at(-1)?.id;
  const unread = thread?.unread_count ?? 0;
  useEffect(() => {
    if (!unread || newest === undefined) return;
    let live = true;
    api<ThreadSummary>(`staff/inbox/threads/${threadId}/read`, { method: 'POST', body: { through: newest } })
      .then((summary) => {
        if (!live) return;
        setData((d) => (d && d.id === summary.id ? { ...d, unread_count: summary.unread_count } : d));
        onSummary(summary);
        refreshOverview();
      })
      .catch(() => live && toast('Could not mark this conversation as read.', 'warn'));
    return () => {
      live = false;
    };
  }, [threadId, unread, newest, setData, onSummary, refreshOverview, toast]);

  const items = useMemo<Item[]>(() => {
    if (!thread) return [];
    const real = thread.messages.map((m) => ({
      key: `m${m.id}`,
      out: m.direction === 'out',
      view: describeMessage(m, thread.channel),
      at: m.sent_at,
      edited: Boolean(m.edited_at) && !m.deleted,
      demo: false,
    }));
    const local = replies.map((r, i) => ({ key: `d${i}`, out: true, view: { text: r.body }, at: r.at, edited: false, demo: true }));
    return [...real, ...local].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  }, [thread, replies]);

  // Keep the newest message in view unless the admin has scrolled up to read older ones.
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useLayoutEffect(() => {
    const el = log.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [items.length]);
  const onScroll = () => {
    const el = log.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  // On a phone the thread sits below the list: bring it into view once it has loaded.
  const panel = useRef<HTMLElement>(null);
  const shown = useRef(false);
  const loaded = thread !== null;
  useEffect(() => {
    if (!loaded || shown.current) return;
    shown.current = true;
    if (window.matchMedia('(max-width: 760px)').matches) panel.current?.scrollIntoView({ block: 'start' });
  }, [loaded]);

  const apply = (updated: ThreadDetail) => {
    setData(updated);
    onSummary(summaryOf(updated));
    void refresh(); // drops any poll that started before the change
  };

  const link = async (number: number | null) => {
    setBusy(true);
    try {
      apply(await api<ThreadDetail>(`staff/inbox/threads/${threadId}/link`, { method: 'POST', body: { order_number: number } }));
      setOrderInput('');
      toast(number ? `Conversation linked to order #${number}` : 'Order link removed');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) toast(`There is no order #${number}.`, 'warn');
      else toast('The link was not saved. Check the connection and try again.', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const onLink = (e: FormEvent) => {
    e.preventDefault();
    const number = Number(orderInput.replace(/[^\d]/g, ''));
    if (number > 0) void link(number);
  };

  const onLabel = async (e: FormEvent) => {
    e.preventDefault();
    if (label === null) return;
    setBusy(true);
    try {
      apply(await api<ThreadDetail>(`staff/inbox/threads/${threadId}`, { method: 'PATCH', body: { staff_label: label.trim() } }));
      setLabel(null);
    } catch {
      toast('The name was not saved. Check the connection and try again.', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const onSave = (e: FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    stick.current = true;
    setReplies(saveDemoReply(sessionStore(), threadId, body));
    onDraft(threadId, '');
    toast('Demo reply saved on this device. Nothing was sent.');
  };

  if (!thread) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <section className="panel conversation" ref={panel} aria-labelledby="thread-title">
        <div className="panelhead">
          <h2 id="thread-title">Message thread</h2>
        </div>
        <p className="empty">{missing ? 'This conversation is not available.' : error ? 'Cannot load this conversation; retrying…' : 'Loading conversation…'}</p>
      </section>
    );
  }

  const channelName = CHANNEL_NAME[thread.channel];
  const suggestions = thread.order_number ? [] : thread.suggested_order_numbers;
  return (
    <section className="panel conversation" ref={panel} aria-labelledby="thread-title">
      <div className="panelhead threadhead">
        <div className="minihead">
          <ChannelTile channel={thread.channel} />
          <div>
            <h2 id="thread-title">{thread.display_name}</h2>
            <span className="sub">
              {channelName}
              {thread.staff_label && thread.provider_name ? ` · profile name ${thread.provider_name}` : ''}
              {' · '}
              <button type="button" className="inlinebtn" onClick={() => setLabel(thread.staff_label || thread.display_name)}>
                Rename
              </button>
            </span>
          </div>
        </div>
        <div className="threadactions">
          {thread.order_number ? (
            <>
              <Link
                className="smallbtn"
                href={`/orders?order=${thread.order_number}`}
                title={thread.linked_by ? `Linked by ${thread.linked_by}` : undefined}
              >
                Order #{thread.order_number}
              </Link>
              <button type="button" className="inlinebtn" onClick={() => link(null)} disabled={busy}>
                Unlink
              </button>
            </>
          ) : (
            <form className="linkform" onSubmit={onLink}>
              <label>
                <span className="sr-only">Order number to link to this conversation</span>
                <input
                  value={orderInput}
                  onChange={(e) => setOrderInput(e.target.value)}
                  inputMode="numeric"
                  placeholder="Order #"
                  maxLength={9}
                  autoComplete="off"
                />
              </label>
              <button type="submit" className="smallbtn" disabled={busy || !orderInput.trim()}>
                Link order
              </button>
            </form>
          )}
        </div>
      </div>
      {label !== null ? (
        <form className="labelform" onSubmit={onLabel}>
          <label className="sr-only" htmlFor="thread-label">
            Name shown for this guest
          </label>
          <input id="thread-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} autoFocus autoComplete="off" />
          <button type="submit" className="smallbtn" disabled={busy}>
            Save name
          </button>
          <button type="button" className="inlinebtn" onClick={() => setLabel(null)}>
            Cancel
          </button>
        </form>
      ) : null}
      {suggestions.length > 0 ? (
        <div className="suggest">
          <span>Same WhatsApp number as {suggestions.map((n) => `#${n}`).join(', ')}. Link only if it is the same guest:</span>
          {suggestions.map((n) => (
            <button key={n} type="button" className="smallbtn" onClick={() => link(n)} disabled={busy}>
              Link #{n}
            </button>
          ))}
        </div>
      ) : null}
      <div className="chatlog" ref={log} onScroll={onScroll} role="log" aria-label={`Messages with ${thread.display_name}`} tabIndex={0}>
        {items.map((item) => (
          <div key={item.key} className={`bubble${item.out ? ' out' : ''}${item.view.note ? ' meta' : ''}${item.demo ? ' demo' : ''}`}>
            {item.view.attachment ? <span className="attach">{item.view.attachment}</span> : null}
            {item.view.text}
            <time dateTime={item.at}>
              {item.demo ? 'Demo reply, not sent · ' : item.edited ? 'Edited · ' : ''}
              {stamp(item.at)}
            </time>
          </div>
        ))}
      </div>
      <form className="compose" onSubmit={onSave}>
        <input
          value={draft}
          onChange={(e) => onDraft(threadId, e.target.value)}
          maxLength={1500}
          required
          aria-label="Demo reply"
          placeholder="Write a demo reply…"
          autoComplete="off"
        />
        <button type="submit" className="primary">
          Save reply
        </button>
      </form>
      <p className="notice">
        Demo replies stay on this device and are never sent. Reply to the guest in {channelName}.
      </p>
    </section>
  );
}
