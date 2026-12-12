import { Suspense } from 'react';

import { OrdersView } from './OrdersView';

export const metadata = { title: 'Orders · Nina’s Restaurant Desk' };

export default function OrdersPage() {
  return (
    <Suspense>
      <OrdersView />
    </Suspense>
  );
}
