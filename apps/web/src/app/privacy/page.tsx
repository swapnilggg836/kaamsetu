'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function PrivacyPage() {
  const { t } = useI18n();
  const points = [
    t.privacy.summary1,
    t.privacy.summary2,
    t.privacy.summary3,
    t.privacy.summary4,
    t.privacy.summary5,
  ];

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="26px" paddingBottom="24px">
        <div style={{ maxWidth: '760px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(22px, 3.4vw, 30px)' }}>{t.privacy.pageTitle}</h1>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '820px', display: 'grid', gap: '14px' }}>
        <div className="ks-badge-warn">{t.privacy.reviewFlag}</div>
        <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
          {points.map((pt) => (
            <p
              key={pt}
              style={{
                margin: 0,
                lineHeight: 1.6,
                background: 'var(--ks-bg)',
                padding: '12px 14px',
                borderRadius: '12px',
              }}
            >
              {pt}
            </p>
          ))}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
            <Link href="/terms" className="ks-btn ks-btn-outline">
              {t.footer.terms}
            </Link>
            <Link href="/safety" className="ks-btn ks-btn-primary">
              {t.footer.safety}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
