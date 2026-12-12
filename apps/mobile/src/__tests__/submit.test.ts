import { NetworkError } from '@/api/client';
import type { Quote, Receipt } from '@/api/types';
import { getPending, listReceipts } from '@/state/receipts';
import { submitOrder } from '@/state/submit';

/** A tiny stand-in for the API: it stores orders by idempotency key, like the real one. */
function fakeApi() {
  const orders = new Map<string, { token: string; body: string; receipt: Receipt }>();
  const posts: string[] = [];
  let next = 1001;
  let mode: 'ok' | 'lose-response' | 'unreachable' = 'ok';
  const respond = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;

  globalThis.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (path.endsWith('/api/v1/orders')) {
      const key = headers['Idempotency-Key'];
      posts.push(key);
      if (mode === 'unreachable') throw new TypeError('Network request failed');
      const body = JSON.parse(String(init?.body));
      const existing = orders.get(key);
      let status = 201;
      if (existing) {
        if (existing.body !== init?.body) return respond(422, { code: 'idempotency_key_reused' });
        status = 200;
      } else {
        const receipt = { number: next++, status: 'new', created_at: new Date().toISOString(), total_cents: 900 } as Receipt;
        orders.set(key, { token: body.guest_token, body: String(init?.body), receipt });
      }
      if (mode === 'lose-response') throw new TypeError('Network request failed'); // saved, answer lost
      return respond(status, orders.get(key)!.receipt);
    }
    if (path.endsWith('/api/v1/receipt')) {
      const found = [...orders.values()].find((o) => o.token === headers['X-Guest-Token']);
      return found ? respond(200, found.receipt) : respond(404, { code: 'not_found' });
    }
    throw new Error(`unexpected ${path}`);
  }) as typeof fetch;

  return { orders, posts, setMode: (m: typeof mode) => (mode = m) };
}

const quote = { id: 'q-1', eligible: true, total_cents: 900 } as Quote;
const contact = { name: 'Arta K.', phone: '044 123 456', note: '' };

beforeEach(() => {
  const store = (jest.requireMock('expo-secure-store') as { __store: Map<string, string> }).__store;
  store.clear();
});

describe('submitOrder', () => {
  it('places the order and keeps its private receipt token', async () => {
    const api = fakeApi();
    const result = await submitOrder(quote, contact);
    expect(result.kind).toBe('placed');
    expect(api.orders.size).toBe(1);
    expect(await getPending()).toBeNull();
    expect((await listReceipts())[0]).toEqual(expect.objectContaining({ number: 1001, token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) }));
  });

  it('keeps the pending order when saving a confirmed receipt fails', async () => {
    const api = fakeApi();
    const storage = jest.requireMock<{ setItemAsync: jest.Mock }>('expo-secure-store');
    const setItem = storage.setItemAsync.getMockImplementation()!;
    storage.setItemAsync.mockImplementationOnce(setItem).mockRejectedValueOnce(new Error('Storage unavailable'));

    await expect(submitOrder(quote, contact)).rejects.toThrow('Storage unavailable');
    expect(await getPending()).not.toBeNull();

    await expect(submitOrder(quote, contact)).resolves.toMatchObject({ kind: 'placed', replayed: true });
    expect(api.posts).toHaveLength(1);
    expect(await listReceipts()).toHaveLength(1);
    expect(await getPending()).toBeNull();
  });

  it('a retry after a timed-out answer finds the saved order instead of creating another', async () => {
    const api = fakeApi();
    api.setMode('lose-response');
    await expect(submitOrder(quote, contact)).rejects.toBeInstanceOf(NetworkError);
    expect(await getPending()).not.toBeNull(); // shown to the guest as "not sent yet"

    api.setMode('ok');
    const retry = await submitOrder(quote, contact);
    expect(retry).toEqual(expect.objectContaining({ kind: 'placed', replayed: true }));
    expect(api.orders.size).toBe(1);
    expect(api.posts).toHaveLength(1); // the receipt check answered; nothing was resent
    expect(await getPending()).toBeNull();
  });

  it('a retry after an unreachable server resends with the same idempotency key', async () => {
    const api = fakeApi();
    api.setMode('unreachable');
    await expect(submitOrder(quote, contact)).rejects.toBeInstanceOf(NetworkError);
    await expect(submitOrder(quote, contact)).rejects.toBeInstanceOf(NetworkError);

    api.setMode('ok');
    const result = await submitOrder(quote, contact);
    expect(result.kind).toBe('placed');
    expect(api.orders.size).toBe(1);
    expect(new Set(api.posts).size).toBe(1);
    expect(api.posts).toHaveLength(3);
  });
});
