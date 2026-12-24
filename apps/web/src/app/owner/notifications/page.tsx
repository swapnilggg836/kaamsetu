'use client';

import { OwnerAuthGuard } from '@/components/OwnerShell';
import NotificationsPage from '@/app/notifications/page';

export default function OwnerNotificationsPage() {
  return (
    <OwnerAuthGuard>
      <NotificationsPage />
    </OwnerAuthGuard>
  );
}
