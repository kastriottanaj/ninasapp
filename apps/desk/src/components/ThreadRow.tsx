'use client';

import Link from 'next/link';

import { when } from '@/lib/format';
import { CHANNEL_NAME } from '@/lib/inbox';
import type { Channel, ThreadSummary } from '@/lib/types';

import { Icon } from './Icon';

export function ChannelTile({ channel }: { channel: Channel }) {
  return (
    <span className={`platform ${channel}`}>
      <Icon name={channel} />
    </span>
  );
}

/** One conversation in a list: channel, guest, latest message, time and an unread dot. */
export function ThreadRow({
  thread,
  className,
  current = false,
  replace = false,
}: {
  thread: ThreadSummary;
  className: 'thread' | 'previewthread';
  current?: boolean;
  replace?: boolean;
}) {
  return (
    <Link
      href={`/inbox?thread=${thread.id}`}
      replace={replace}
      scroll={false}
      className={`${className}${current ? ' on' : ''}`}
      aria-current={current ? 'true' : undefined}
    >
      <ChannelTile channel={thread.channel} />
      <span className="threadtext">
        <strong>
          {thread.display_name} <span className="channeltext">· {CHANNEL_NAME[thread.channel]}</span>
        </strong>
        <small>{thread.last_message_preview}</small>
      </span>
      {thread.last_message_at ? (
        <time className="timestamp" dateTime={thread.last_message_at}>
          {when(thread.last_message_at)}
        </time>
      ) : null}
      {thread.unread_count > 0 ? <span className="unread" role="img" aria-label={`${thread.unread_count} unread`} /> : null}
    </Link>
  );
}
