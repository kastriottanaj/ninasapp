import { describe, expect, it } from 'vitest';

import { when, stamp } from './format';
import { clearDemoReplies, demoReplies, describeMessage, evidence, saveDemoReply } from './inbox';
import type { ChannelStatus, InboxMessage } from './types';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

const message = (patch: Partial<InboxMessage>): InboxMessage => ({
  id: 1,
  direction: 'in',
  kind: 'text',
  body: 'A mund ta sillni porosinë te hyrja B?',
  attachment_types: [],
  sent_at: '2026-12-12T11:43:00Z',
  edited_at: null,
  deleted: false,
  ...patch,
});

const channel = (patch: Partial<ChannelStatus>): ChannelStatus => ({
  channel: 'instagram',
  name: 'Instagram',
  state: 'awaiting_first_message',
  webhook_path: '/webhooks/instagram',
  missing_settings: [],
  challenge_verified_at: null,
  last_event_at: null,
  events_received: 0,
  rejected_signatures: 0,
  last_rejected_at: null,
  foreign_account_events: 0,
  ...patch,
});

describe('inbox timestamps', () => {
  const now = new Date('2026-12-12T15:00:00Z'); // 16:00 in Prishtina
  it('shows only the time for today and the date before that, in Kosovo time', () => {
    expect(when('2026-12-12T11:43:00Z', now)).toBe('12:43');
    expect(when('2026-12-11T11:43:00Z', now)).toBe('11 Dec');
    expect(stamp('2026-12-11T11:43:00Z', now)).toBe('11 Dec, 12:43');
    expect(when('2026-12-11T23:30:00Z', now)).toBe('00:30'); // already the 12th in Prishtina
  });
});

describe('message bubbles', () => {
  it('shows text as sent', () => {
    expect(describeMessage(message({}), 'instagram')).toEqual({ text: 'A mund ta sillni porosinë te hyrja B?' });
  });
  it('labels attachments without showing media', () => {
    expect(describeMessage(message({ kind: 'attachment', body: '', attachment_types: ['image', 'image'] }), 'whatsapp')).toEqual({ text: '', attachment: 'Photo' });
    expect(describeMessage(message({ kind: 'attachment', body: 'Kjo', attachment_types: ['reel'] }), 'instagram').attachment).toBe('Shared reel');
  });
  it('points to the original app for unsupported messages and says when a guest unsent one', () => {
    expect(describeMessage(message({ kind: 'unsupported', body: '' }), 'viber')).toEqual({
      text: 'This message type can’t be shown here. Open Viber to view it.',
      note: 'unsupported',
    });
    expect(describeMessage(message({ deleted: true, body: '' }), 'instagram').note).toBe('deleted');
  });
});

describe('channel evidence', () => {
  const now = new Date('2026-12-12T15:00:00Z');
  it('says nothing when nothing has happened', () => {
    expect(evidence(channel({}), now)).toEqual([]);
  });
  it('describes verification, traffic, refusals and foreign events', () => {
    expect(
      evidence(
        channel({
          challenge_verified_at: '2026-12-12T09:00:00Z',
          last_event_at: '2026-12-12T11:43:00Z',
          events_received: 3,
          rejected_signatures: 1,
          last_rejected_at: '2026-12-12T10:00:00Z',
          foreign_account_events: 2,
        }),
        now,
      ),
    ).toEqual([
      'Callback verified 10:00',
      '3 messages received, latest 12:43',
      '1 unsigned or wrongly signed request refused, latest 11:00',
      '2 events for another account ignored',
    ]);
  });
});

describe('demo replies', () => {
  it('stay per conversation in this tab and are cleared at sign-out', () => {
    const storage = new MemoryStorage();
    saveDemoReply(storage, 7, '  Po, e sjellim te hyrja B.  ', new Date('2026-12-12T11:45:00Z'));
    expect(demoReplies(storage, 7)).toEqual([{ body: 'Po, e sjellim te hyrja B.', at: '2026-12-12T11:45:00.000Z' }]);
    expect(demoReplies(storage, 8)).toEqual([]);
    clearDemoReplies(storage);
    expect(demoReplies(storage, 7)).toEqual([]);
  });
  it('survive corrupted storage', () => {
    const storage = new MemoryStorage();
    storage.setItem('ninas-desk-demo-replies', '{not json');
    expect(demoReplies(storage, 7)).toEqual([]);
  });
});
