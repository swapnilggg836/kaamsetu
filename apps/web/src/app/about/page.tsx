'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function AboutPage() {
  const { t } = useI18n();

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="28px" paddingBottom="28px">
        <div style={{ display: 'grid', gap: '8px', maxWidth: '720px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(24px, 3.6vw, 32px)' }}>
            {t.publicPages.aboutTitle}
          </h1>
          <p style={{ margin: 0, color: '#E2E8F0', fontSize: '15px', lineHeight: 1.55 }}>
            {t.publicPages.aboutSubtitle}
          </p>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '18px', maxWidth: '920px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
            {t.publicPages.aboutMissionTitle}
          </h2>
          <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--ks-text)' }}>
            {t.publicPages.aboutMissionBody}
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '14px',
          }}
        >
          <div className="ks-card" style={{ display: 'grid', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '17px', color: 'var(--ks-navy)' }}>
              {t.publicPages.aboutRolesTitle}
            </h3>
            <p
              style={{
                margin: 0,
                fontSize: '14px',
                lineHeight: 1.6,
                color: 'var(--ks-text-muted)',
              }}
            >
              {t.publicPages.aboutWorkerRole}
            </p>
            <p
              style={{
                margin: 0,
                fontSize: '14px',
                lineHeight: 1.6,
                color: 'var(--ks-text-muted)',
              }}
            >
              {t.publicPages.aboutOwnerRole}
            </p>
          </div>

          <div
            className="ks-card"
            style={{
              display: 'grid',
              gap: '8px',
              background: 'var(--ks-pale-yellow)',
              borderColor: 'var(--ks-yellow)',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '17px', color: 'var(--ks-navy)' }}>
              {t.publicPages.aboutTrustTitle}
            </h3>
            <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: 'var(--ks-text)' }}>
              {t.publicPages.aboutTrustBody}
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
              <Link href="/jobs" className="ks-btn ks-btn-primary">
                {t.nav.findWork}
              </Link>
              <Link href="/safety" className="ks-btn ks-btn-outline">
                {t.footer.safety}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
