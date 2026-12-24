'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function ContactPage() {
  const { t } = useI18n();

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="28px" paddingBottom="28px">
        <div style={{ display: 'grid', gap: '8px', maxWidth: '720px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(24px, 3.6vw, 32px)' }}>
            {t.publicPages.contactTitle}
          </h1>
          <p style={{ margin: 0, color: '#E2E8F0', fontSize: '15px', lineHeight: 1.55 }}>
            {t.publicPages.contactSubtitle}
          </p>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '820px' }}>
        <div
          className="ks-card"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '20px',
            alignItems: 'center',
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <img
              src="/images/support-agent.jpg"
              alt={t.publicPages.contactSupportTitle}
              style={{
                width: '180px',
                height: '180px',
                objectFit: 'cover',
                borderRadius: '50%',
                border: '3px solid var(--ks-yellow)',
                margin: '0 auto',
                display: 'block',
              }}
            />
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
              {t.publicPages.contactSupportTitle}
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: '14px',
                color: 'var(--ks-text-muted)',
                lineHeight: 1.6,
              }}
            >
              {t.publicPages.contactSupportBody}
            </p>
            <div
              style={{
                background: 'var(--ks-bg)',
                padding: '12px',
                borderRadius: '12px',
                fontSize: '13.5px',
                display: 'grid',
                gap: '4px',
              }}
            >
              <div>
                <strong>{t.publicPages.contactHoursLabel}:</strong>{' '}
                {t.publicPages.contactHoursValue}
              </div>
              <div>
                <strong>{t.publicPages.contactLocationLabel}:</strong> {t.footer.serviceAreaLabel}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link href="/help#report" className="ks-btn ks-btn-primary">
                {t.publicPages.contactReportBtn}
              </Link>
              <Link href="/safety" className="ks-btn ks-btn-outline">
                {t.publicPages.contactSafetyBtn}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
