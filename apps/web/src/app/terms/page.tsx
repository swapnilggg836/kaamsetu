'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function TermsPage() {
  const { t } = useI18n();
  const clauses = [
    { title: t.publicPages.terms1Title, body: t.publicPages.terms1Body },
    { title: t.publicPages.terms2Title, body: t.publicPages.terms2Body },
    { title: t.publicPages.terms3Title, body: t.publicPages.terms3Body },
    { title: t.publicPages.terms4Title, body: t.publicPages.terms4Body },
    { title: t.publicPages.terms5Title, body: t.publicPages.terms5Body },
  ];

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="26px" paddingBottom="24px">
        <div style={{ display: 'grid', gap: '8px', maxWidth: '760px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(22px, 3.4vw, 30px)' }}>
            {t.publicPages.termsTitle}
          </h1>
          <p style={{ margin: 0, color: '#E2E8F0', fontSize: '15px' }}>
            {t.publicPages.termsSubtitle}
          </p>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '820px', display: 'grid', gap: '14px' }}>
        {clauses.map((c) => (
          <div key={c.title} className="ks-card" style={{ display: 'grid', gap: '6px' }}>
            <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>{c.title}</strong>
            <p
              style={{
                margin: 0,
                color: 'var(--ks-text-muted)',
                lineHeight: 1.6,
                fontSize: '14px',
              }}
            >
              {c.body}
            </p>
          </div>
        ))}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link href="/privacy" className="ks-btn ks-btn-outline">
            {t.footer.privacy}
          </Link>
          <Link href="/safety" className="ks-btn ks-btn-primary">
            {t.footer.safety}
          </Link>
        </div>
      </div>
    </div>
  );
}
