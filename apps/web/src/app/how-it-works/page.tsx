'use client';

import Link from 'next/link';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';

export default function HowItWorksPage() {
  const { t } = useI18n();

  const workerSteps = [
    { title: t.home.step1Title, body: t.home.step1Body },
    { title: t.home.step2Title, body: t.home.step2Body },
    { title: t.home.step3Title, body: t.home.step3Body },
  ];

  const ownerSteps = [
    { title: t.publicPages.howOwnerStep1Title, body: t.publicPages.howOwnerStep1Body },
    { title: t.publicPages.howOwnerStep2Title, body: t.publicPages.howOwnerStep2Body },
    { title: t.publicPages.howOwnerStep3Title, body: t.publicPages.howOwnerStep3Body },
  ];

  return (
    <div style={{ display: 'grid', gap: '24px', paddingBottom: '20px' }}>
      <NavyWaveHeader paddingTop="28px" paddingBottom="28px">
        <div style={{ display: 'grid', gap: '8px', maxWidth: '720px' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(24px, 3.6vw, 32px)' }}>
            {t.publicPages.howTitle}
          </h1>
          <p style={{ margin: 0, color: '#E2E8F0', fontSize: '15px', lineHeight: 1.55 }}>
            {t.publicPages.howSubtitle}
          </p>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '24px', maxWidth: '960px' }}>
        <section style={{ display: 'grid', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
              {t.publicPages.howWorkerHeading}
            </h2>
            <Link href="/jobs" className="ks-btn ks-btn-primary">
              {t.publicPages.howCtaWorker}
            </Link>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '12px',
            }}
          >
            {workerSteps.map((s) => (
              <div key={s.title} className="ks-card" style={{ display: 'grid', gap: '8px' }}>
                <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>{s.title}</strong>
                <p
                  style={{
                    margin: 0,
                    fontSize: '14px',
                    color: 'var(--ks-text-muted)',
                    lineHeight: 1.55,
                  }}
                >
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section style={{ display: 'grid', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
              {t.publicPages.howOwnerHeading}
            </h2>
            <Link href="/register?role=BUSINESS_OWNER" className="ks-btn ks-btn-navy">
              {t.publicPages.howCtaOwner}
            </Link>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '12px',
            }}
          >
            {ownerSteps.map((s) => (
              <div key={s.title} className="ks-card" style={{ display: 'grid', gap: '8px' }}>
                <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>{s.title}</strong>
                <p
                  style={{
                    margin: 0,
                    fontSize: '14px',
                    color: 'var(--ks-text-muted)',
                    lineHeight: 1.55,
                  }}
                >
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
