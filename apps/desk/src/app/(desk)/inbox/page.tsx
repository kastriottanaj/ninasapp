import { PageHeading } from '@/components/DeskShell';

export const metadata = { title: 'Inbox · Nina’s Restaurant Desk' };

export default function InboxPage() {
  return (
    <>
      <PageHeading kicker="Guest messages" title="Inbox" />
      <p className="empty">The unified inbox is being connected.</p>
    </>
  );
}
