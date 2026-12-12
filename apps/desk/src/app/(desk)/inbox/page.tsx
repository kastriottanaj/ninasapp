import { Suspense } from 'react';

import { InboxView } from './InboxView';

export const metadata = { title: 'Inbox · Nina’s Restaurant Desk' };

export default function InboxPage() {
  return (
    <Suspense>
      <InboxView />
    </Suspense>
  );
}
