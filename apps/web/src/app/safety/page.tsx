'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function SafetyPage() {
  const { t } = useI18n();
  const rules = [
    { title: t.publicPages.safety1Title, body: t.publicPages.safety1Body, warn: true },
    { title: t.publicPages.safety2Title, body: t.publicPages.safety2Body, warn: true },
    { title: t.publicPages.safety3Title, body: t.publicPages.safety3Body, warn: false },
    { title: t.publicPages.safety4Title, body: t.publicPages.safety4Body, warn: false },
  ];

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="26px" paddingBottom="24px">
        <div style={{ display: 'grid', gap: '8px', maxWidth: '760px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(22px, 3.4vw, 30px)' }}>
            {t.publicPages.safetyTitle}
          </h1>
          <p style={{ margin: 0, color: '#E2E8F0', fontSize: '15px' }}>
            {t.publicPages.safetySubtitle}
          </p>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '880px', display: 'grid', gap: '16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '14px',
          }}
        >
          {rules.map((rule) => (
            <div
              key={rule.title}
              className="ks-card"
              style={{
                display: 'grid',
                gap: '8px',
                background: rule.warn ? 'var(--ks-pale-yellow)' : 'var(--ks-surface)',
                borderColor: rule.warn ? 'var(--ks-yellow)' : 'var(--ks-border)',
              }}
            >
              <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>{rule.title}</strong>
              <p style={{ margin: 0, color: 'var(--ks-text)', lineHeight: 1.6, fontSize: '14px' }}>
                {rule.body}
              </p>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link href="/help#report" className="ks-btn ks-btn-primary">
            {t.publicPages.safetyReportCta}
          </Link>
          <Link href="/privacy" className="ks-btn ks-btn-outline">
            {t.footer.privacy}
          </Link>
        </div>
      </div>
    </div>
  );
}
