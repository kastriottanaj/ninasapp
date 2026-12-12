import { apiBaseUrl } from './config';
import type { MenuResponse, OrderCreateRequest, Quote, QuoteChanged, QuoteRequest, Receipt } from './types';

export class NetworkError extends Error {
  constructor(public cause?: unknown) {
    super('network');
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { code?: string } & Record<string, unknown>,
  ) {
    super(`api ${status} ${body?.code ?? ''}`);
  }
}

const TIMEOUT_MS = 15000;

async function request<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api/v1/${path}`, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json', ...(init.headers ?? {}) },
      signal: controller.signal,
    });
  } catch (err) {
    throw new NetworkError(err); // offline, DNS, timeout: the cart is kept and can be resent
  } finally {
    clearTimeout(timer);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body);
  return { status: response.status, body: body as T };
}

export const getMenu = async () => (await request<MenuResponse>('menu')).body;

export const createQuote = async (body: QuoteRequest) =>
  (await request<Quote>('quotes', { method: 'POST', body: JSON.stringify(body) })).body;

export type PlaceOrderResult =
  | { kind: 'placed'; receipt: Receipt; replayed: boolean }
  | { kind: 'revised'; quote: Quote; previousTotal: number }
  | { kind: 'not_eligible'; quote: Quote | null }
  | { kind: 'conflict'; code: string };

export async function placeOrder(idempotencyKey: string, body: OrderCreateRequest): Promise<PlaceOrderResult> {
  try {
    const { status, body: receipt } = await request<Receipt>('orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    });
    return { kind: 'placed', receipt, replayed: status === 200 };
  } catch (err) {
    if (err instanceof ApiError && err.status === 409 && err.body.code === 'quote_changed') {
      const changed = err.body as unknown as QuoteChanged;
      return { kind: 'revised', quote: changed.quote, previousTotal: changed.previous_total_cents };
    }
    if (err instanceof ApiError && err.status === 422 && err.body.code === 'not_eligible') {
      return { kind: 'not_eligible', quote: (err.body.quote as Quote) ?? null };
    }
    if (err instanceof ApiError && (err.status === 409 || err.status === 422)) {
      return { kind: 'conflict', code: String(err.body.code ?? 'conflict') };
    }
    throw err;
  }
}

export async function getReceipt(token: string): Promise<Receipt | null> {
  try {
    return (await request<Receipt>('receipt', { headers: { 'X-Guest-Token': token } })).body;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
