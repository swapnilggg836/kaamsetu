'use client';

import Link from 'next/link';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';

export default function ForbiddenPage() {
  const { t } = useI18n();
  const { user } = useAuth();

  const homeOrDashboard = user ? getDashboardPathForRole(user.role) : '/';

  return (
    <div className="ks-container" style={{ padding: '40px 16px', maxWidth: '520px' }}>
      <div className="ks-card" style={{ display: 'grid', gap: '16px', textAlign: 'center' }}>
        <div
          style={{
            margin: '0 auto',
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: '#FEF2F2',
            color: 'var(--ks-error)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '20px',
          }}
        >
          403
        </div>
        <h1 style={{ margin: 0, fontSize: '22px', color: 'var(--ks-navy)' }}>
          {t.errors.ACCESS_DENIED_TITLE}
        </h1>
        <p style={{ margin: 0, color: 'var(--ks-text-muted)', lineHeight: 1.5 }}>
          {t.errors.ACCESS_DENIED_BODY}
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {user && (
            <Link href={homeOrDashboard} className="ks-btn ks-btn-primary">
              {t.errors.GO_TO_MY_DASHBOARD}
            </Link>
          )}
          <Link href="/" className="ks-btn ks-btn-outline">
            {t.errors.GO_HOME}
          </Link>
        </div>
      </div>
    </div>
  );
}
