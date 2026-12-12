import { secure } from './secure';

// Private receipt tokens, so a guest can reopen their receipt after a restart. Each token can
// read exactly one order; the display number alone grants nothing.
const RECEIPTS_KEY = 'ninas.receipts.v1';
const PENDING_KEY = 'ninas.pending-order.v1';

export type StoredReceipt = { number: number; token: string; placedAt: string };

export async function listReceipts(): Promise<StoredReceipt[]> {
  try {
    return JSON.parse((await secure.get(RECEIPTS_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export async function saveReceipt(entry: StoredReceipt): Promise<void> {
  const others = (await listReceipts()).filter((r) => r.number !== entry.number);
  await secure.set(RECEIPTS_KEY, JSON.stringify([entry, ...others].slice(0, 10)));
}

export async function findReceipt(number: number): Promise<StoredReceipt | null> {
  return (await listReceipts()).find((r) => r.number === number) ?? null;
}

/** A submission that was sent but whose answer never arrived (timeout, app killed, offline). */
export type PendingSubmission = {
  idempotencyKey: string;
  guestToken: string;
  quoteId: string;
  totalCents: number;
  name: string;
  phone: string;
  note: string;
  createdAt: string;
};

export async function getPending(): Promise<PendingSubmission | null> {
  try {
    const raw = await secure.get(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingSubmission) : null;
  } catch {
    return null;
  }
}

export const setPending = (p: PendingSubmission) => secure.set(PENDING_KEY, JSON.stringify(p));
export const clearPending = () => secure.remove(PENDING_KEY);
