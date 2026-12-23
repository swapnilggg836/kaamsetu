'use client';

import { useI18n } from '@/components/I18nProvider';

export default function PrivacyPage() {
  const { t } = useI18n();

  return (
    <div className="ks-container" style={{ padding: '28px 16px', maxWidth: '760px' }}>
      <div className="ks-card" style={{ display: 'grid', gap: '14px' }}>
        <h1 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.privacy.pageTitle}</h1>
        <div className="ks-badge-warn">{t.privacy.reviewFlag}</div>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{t.privacy.summary1}</p>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{t.privacy.summary2}</p>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{t.privacy.summary3}</p>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{t.privacy.summary4}</p>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{t.privacy.summary5}</p>
      </div>
    </div>
  );
}
