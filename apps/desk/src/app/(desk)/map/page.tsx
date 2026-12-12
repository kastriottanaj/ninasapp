import { Suspense } from 'react';

import { MapView } from './MapView';

export const metadata = { title: 'Delivery map · Nina’s Restaurant Desk' };

export default function MapPage() {
  return (
    <Suspense>
      <MapView />
    </Suspense>
  );
}
