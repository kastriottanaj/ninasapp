import { getReceipt, placeOrder, type PlaceOrderResult } from '@/api/client';
import type { Quote, Receipt } from '@/api/types';
import { newGuestToken, newIdempotencyKey } from '@/lib/random';

import { clearPending, getPending, saveReceipt, setPending } from './receipts';

export type Contact = { name: string; phone: string; note: string };

async function landed(token: string, receipt: Receipt): Promise<PlaceOrderResult> {
  await saveReceipt({ number: receipt.number, token, placedAt: receipt.created_at });
  await clearPending();
  return { kind: 'placed', receipt, replayed: true };
}

/**
 * If an earlier submission never got an answer (timeout, offline, app closed), find out whether
 * it reached Nina's. Returns the order when it did, null when it did not (or nothing is pending).
 * Network errors propagate: the submission then stays pending.
 */
export async function resolvePending(): Promise<PlaceOrderResult | null> {
  const earlier = await getPending();
  if (!earlier) return null;
  const receipt = await getReceipt(earlier.guestToken);
  return receipt ? landed(earlier.guestToken, receipt) : null;
}

/**
 * Sends the order exactly once. An unanswered earlier attempt keeps its idempotency key and
 * receipt token, so a retry can never create a second order on the server.
 */
export async function submitOrder(quote: Quote, contact: Contact): Promise<PlaceOrderResult> {
  const resolved = await resolvePending();
  if (resolved) return resolved;

  const earlier = await getPending();
  const pending = {
    idempotencyKey: earlier?.idempotencyKey ?? newIdempotencyKey(),
    guestToken: earlier?.guestToken ?? newGuestToken(),
    quoteId: quote.id,
    totalCents: quote.total_cents,
    ...contact,
    createdAt: earlier?.createdAt ?? new Date().toISOString(),
  };
  await setPending(pending); // written before sending, so a crash mid-request is recoverable

  const result = await placeOrder(pending.idempotencyKey, {
    quote_id: pending.quoteId,
    guest_token: pending.guestToken,
    customer: { name: contact.name, phone: contact.phone },
    note: contact.note,
  });

  if (result.kind === 'conflict' && result.code === 'idempotency_key_reused') {
    // The earlier attempt landed meanwhile with different details: that order stands.
    const receipt = await getReceipt(pending.guestToken);
    if (receipt) return landed(pending.guestToken, receipt);
  }
  await clearPending(); // a definite answer arrived
  if (result.kind === 'placed') {
    await saveReceipt({ number: result.receipt.number, token: pending.guestToken, placedAt: result.receipt.created_at });
  }
  return result;
}
