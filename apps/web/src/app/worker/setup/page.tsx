'use client';

import { WorkerProfileForm } from '@/components/WorkerProfileForm';

export default function WorkerSetupPage() {
  return (
    <div className="ks-container" style={{ padding: '20px 16px 32px', maxWidth: '760px' }}>
      <WorkerProfileForm mode="setup" />
    </div>
  );
}
