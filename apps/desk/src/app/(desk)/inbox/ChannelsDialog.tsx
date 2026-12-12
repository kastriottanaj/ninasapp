'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/Icon';
import { ChannelTile } from '@/components/ThreadRow';
import { api } from '@/lib/api';
import { CHANNEL_INFO, SETUP, STATE_LABEL, evidence } from '@/lib/inbox';
import type { ChannelStatus } from '@/lib/types';

/** Truthful connection status: the server reports what it has actually received. */
export function ChannelsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<ChannelStatus[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    api<ChannelStatus[]>('staff/inbox/channels')
      .then((r) => {
        if (!live) return;
        setRows(r);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open]);

  const demo = rows?.some((r) => r.state === 'demo');
  return (
    <dialog ref={dialog} className="modal" aria-labelledby="channels-title" onClose={onClose}>
      <div className="row">
        <h2 id="channels-title" className="sectiontitle">
          Inbox channels
        </h2>
        <button type="button" className="close" aria-label="Close channels" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <p>
        {demo
          ? 'This development server shows sample conversations. A channel switches to live messages once its settings are on the server and the provider sends a signed message.'
          : 'Each status reflects signed messages this server has actually received. Replies are made in the original app.'}
      </p>
      {failed ? <p className="banner">Cannot load channel status. Close and try again.</p> : null}
      <div className="connlist">
        {rows === null && !failed ? <p className="empty">Loading…</p> : null}
        {rows?.map((c) => {
          const facts = evidence(c);
          return (
            <div className="connection" key={c.channel}>
              <div className="connhead">
                <ChannelTile channel={c.channel} />
                <b>{c.name}</b>
                <span className={`count state-${c.state}`}>{STATE_LABEL[c.state]}</span>
              </div>
              <p>{CHANNEL_INFO[c.channel]}</p>
              {facts.length > 0 ? (
                <ul className="evidence">
                  {facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              ) : null}
              <details>
                <summary>Connection setup</summary>
                <p>{SETUP[c.channel].steps}</p>
                <p>
                  Callback URL: <code>https://‹API address›{c.webhook_path}</code>
                </p>
                {c.missing_settings.length > 0 ? (
                  <p className="missing">
                    Still missing on the server: {c.missing_settings.map((m) => <code key={m}>{m}</code>)}
                  </p>
                ) : (
                  <p>All settings are on the server.</p>
                )}
                <a target="_blank" rel="noopener noreferrer" href={SETUP[c.channel].guide}>
                  Provider setup guide
                </a>
              </details>
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
