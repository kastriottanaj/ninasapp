import { stamp } from './format';
import type { Channel, ChannelState, ChannelStatus, InboxMessage } from './types';

export const CHANNELS: Channel[] = ['instagram', 'whatsapp', 'viber'];
export const CHANNEL_NAME: Record<Channel, string> = { instagram: 'Instagram', whatsapp: 'WhatsApp', viber: 'Viber' };

export const STATE_LABEL: Record<ChannelState, string> = {
  demo: 'Demo',
  setup_needed: 'Setup needed',
  awaiting_first_message: 'Awaiting a message',
  receiving: 'Receiving',
};

export const CHANNEL_INFO: Record<Channel, string> = {
  instagram: 'Receive direct messages addressed to the restaurant’s Instagram professional account.',
  whatsapp: 'Receive messages sent to the restaurant’s WhatsApp Business Platform number.',
  viber: 'Receive messages sent to the restaurant’s Viber bot.',
};

export const SETUP: Record<Channel, { steps: string; guide: string }> = {
  instagram: {
    steps: 'Connect Nina’s Instagram professional account to the Meta app and subscribe it to the messages webhook field.',
    guide: 'https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/',
  },
  whatsapp: {
    steps: 'Subscribe Nina’s WhatsApp Business Account to the Meta app and enable the messages webhook field.',
    guide: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/overview',
  },
  viber: {
    steps: 'Register this callback with set_webhook using the token of Nina’s approved Viber bot.',
    guide: 'https://developers.viber.com/docs/api/rest-bot-api/',
  },
};

const ATTACHMENT_LABEL: Record<string, string> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Voice message',
  file: 'File',
  sticker: 'Sticker',
  location: 'Location',
  contact: 'Contact card',
  link: 'Link',
  share: 'Shared post',
  post: 'Shared post',
  reel: 'Shared reel',
  story: 'Story reply',
  story_mention: 'Story mention',
};

export type MessageView = { text: string; attachment?: string; note?: 'deleted' | 'unsupported' };

/** What a bubble shows. Media itself is never downloaded or displayed in the desk. */
export function describeMessage(message: InboxMessage, channel: Channel): MessageView {
  if (message.deleted) return { text: 'Message deleted by the guest', note: 'deleted' };
  if (message.kind === 'unsupported') {
    return { text: `This message type can’t be shown here. Open ${CHANNEL_NAME[channel]} to view it.`, note: 'unsupported' };
  }
  if (message.attachment_types.length > 0) {
    const labels = [...new Set(message.attachment_types.map((t) => ATTACHMENT_LABEL[t] ?? 'Attachment'))];
    return { text: message.body, attachment: labels.join(', ') };
  }
  return { text: message.body };
}

/** Evidence behind a channel's state, in plain words. Nothing here is a secret. */
export function evidence(c: ChannelStatus, now: Date = new Date()): string[] {
  const lines: string[] = [];
  if (c.challenge_verified_at) lines.push(`Callback verified ${stamp(c.challenge_verified_at, now)}`);
  if (c.last_event_at) {
    const count = `${c.events_received} message${c.events_received === 1 ? '' : 's'} received`;
    lines.push(`${count}, latest ${stamp(c.last_event_at, now)}`);
  }
  if (c.rejected_signatures > 0) {
    const plural = c.rejected_signatures === 1 ? 'request' : 'requests';
    lines.push(`${c.rejected_signatures} unsigned or wrongly signed ${plural} refused${c.last_rejected_at ? `, latest ${stamp(c.last_rejected_at, now)}` : ''}`);
  }
  if (c.foreign_account_events > 0) {
    lines.push(`${c.foreign_account_events} event${c.foreign_account_events === 1 ? '' : 's'} for another account ignored`);
  }
  return lines;
}

// --- Demo replies --------------------------------------------------------------------------------
// The composer never sends anything to a guest. Saved demo replies live in this browser tab's
// sessionStorage only and are cleared at sign-out.

export type DemoReply = { body: string; at: string };
const DEMO_KEY = 'ninas-desk-demo-replies';

function readAll(storage: Storage | undefined): Record<string, DemoReply[]> {
  try {
    const parsed = JSON.parse(storage?.getItem(DEMO_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function demoReplies(storage: Storage | undefined, threadId: number): DemoReply[] {
  const list = readAll(storage)[String(threadId)];
  return Array.isArray(list) ? list.filter((r) => typeof r?.body === 'string' && typeof r?.at === 'string') : [];
}

export function saveDemoReply(storage: Storage | undefined, threadId: number, body: string, now: Date = new Date()): DemoReply[] {
  const all = readAll(storage);
  const next = [...demoReplies(storage, threadId), { body: body.trim().slice(0, 1500), at: now.toISOString() }];
  all[String(threadId)] = next;
  storage?.setItem(DEMO_KEY, JSON.stringify(all));
  return next;
}

export function clearDemoReplies(storage: Storage | undefined) {
  storage?.removeItem(DEMO_KEY);
}

export function sessionStore(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}
