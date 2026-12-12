import type { Receipt } from '@/api/types';
import { sq } from '@/i18n/sq';

/** The customer-facing sentence for an order's current status. */
export function statusSentence(r: Pick<Receipt, 'status' | 'fulfillment'>): string {
  const pickup = r.fulfillment === 'pickup';
  switch (r.status) {
    case 'new':
      return sq.receipt.status.new;
    case 'preparing':
      return sq.receipt.status.preparing;
    case 'ready':
      return pickup ? sq.receipt.status.readyPickup : sq.receipt.status.readyDelivery;
    case 'completed':
      return pickup ? sq.receipt.status.completedPickup : sq.receipt.status.completedDelivery;
  }
}
