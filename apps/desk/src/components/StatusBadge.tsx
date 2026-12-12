import { STATUS_LABEL } from '@/lib/format';
import type { OrderStatus } from '@/lib/types';

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`status s-${status}`}>{STATUS_LABEL[status]}</span>;
}
