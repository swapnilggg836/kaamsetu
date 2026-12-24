'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { JobCard, JobCardData } from '@/components/JobCard';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { ApiCategoryItem, apiFetch } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [latestJobs, setLatestJobs] = useState<JobCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPlaceholderArea, setIsPlaceholderArea] = useState(false);

  const loadHomeData = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [cats, area, jobsRes] = await Promise.all([
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        apiFetch<{ isPlaceholder: boolean }>('/service-area/config', { locale }).catch(() => ({
          isPlaceholder: false,
        })),
        apiFetch<{ items: JobCardData[] }>(`/jobs/search?locale=${locale}&limit=6`, { locale }),
      ]);
      setCategories(cats);
      setIsPlaceholderArea(area.isPlaceholder);
      setLatestJobs(Array.isArray(jobsRes.items) ? jobsRes.items : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    void loadHomeData();
  }, [loadHomeData]);

  const categoryCards = categories.flatMap((cat) => [cat, ...cat.children]).slice(0, 8);

  return (
    <div style={{ display: 'grid', gap: '28px', paddingBottom: '20px' }}>
      {/* Navy Hero with Yellow Wave Curve + Curved Hero Image (Showcase Screen 1) */}
      <NavyWaveHeader paddingTop="32px" paddingBottom="36px">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
            gap: '24px',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'grid', gap: '14px' }}>
            <span
              className="ks-pill"
              style={{
                background: 'rgba(255, 244, 199, 0.16)',
                color: 'var(--ks-pale-yellow)',
                width: 'fit-content',
                fontSize: '12.5px',
              }}
            >
              {t.common.yeolaNotice}
            </span>

            <h1 style={{ margin: 0, fontSize: 'clamp(26px, 4vw, 38px)', lineHeight: 1.2 }}>
              {t.home.heroTitle}
            </h1>

            <p style={{ margin: 0, color: '#E2E8F0', fontSize: '16px', lineHeight: 1.55 }}>
              {t.home.heroSubtitle}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                router.push(
                  `/jobs${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`,
                );
              }}
              style={{
                display: 'flex',
                gap: '8px',
                background: '#FFFFFF',
                padding: '6px',
                borderRadius: '14px',
                boxShadow: '0 8px 20px rgba(15, 36, 56, 0.25)',
                flexWrap: 'wrap',
              }}
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.home.searchPlaceholder}
                aria-label={t.jobs.searchTitle}
                className="ks-input"
                style={{ flex: '1 1 180px', border: 'none', minHeight: '46px' }}
              />
              <button
                type="submit"
                className="ks-btn ks-btn-primary"
                style={{ minHeight: '46px', padding: '10px 22px' }}
              >
                {t.common.search}
              </button>
            </form>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link href="/jobs" className="ks-btn ks-btn-primary">
                {t.nav.findWork} →
              </Link>
              <Link
                href="/register?role=BUSINESS_OWNER"
                className="ks-btn ks-btn-outline"
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  borderColor: 'rgba(255,244,199,0.5)',
                  color: '#FFFFFF',
                }}
              >
                {t.auth.roleOwner}
              </Link>
            </div>
          </div>

          <div className="ks-hero-photo-frame">
            <img
              src="/images/hero-yeola.jpg"
              alt={t.home.heroTitle}
              style={{
                width: '100%',
                height: 'auto',
                maxHeight: '320px',
                objectFit: 'cover',
                display: 'block',
              }}
            />
          </div>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '28px' }}>
        {isPlaceholderArea && <div className="ks-badge-warn">{t.common.placeholderDataBanner}</div>}

        {/* 3 Showcase Value Cards */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '14px',
          }}
        >
          <div className="ks-card" style={{ display: 'grid', gap: '8px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
              {t.home.workerCardTitle}
            </h2>
            <p
              style={{
                margin: 0,
                color: 'var(--ks-text-muted)',
                lineHeight: 1.5,
                fontSize: '14px',
              }}
            >
              {t.home.workerCardBody}
            </p>
            <div style={{ marginTop: '4px' }}>
              <Link href="/register" className="ks-btn ks-btn-primary" style={{ width: '100%' }}>
                {t.auth.roleWorker}
              </Link>
            </div>
          </div>

          <div className="ks-card" style={{ display: 'grid', gap: '8px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
              {t.home.ownerCardTitle}
            </h2>
            <p
              style={{
                margin: 0,
                color: 'var(--ks-text-muted)',
                lineHeight: 1.5,
                fontSize: '14px',
              }}
            >
              {t.home.ownerCardBody}
            </p>
            <div style={{ marginTop: '4px' }}>
              <Link
                href="/register?role=BUSINESS_OWNER"
                className="ks-btn ks-btn-navy"
                style={{ width: '100%' }}
              >
                {t.auth.roleOwner}
              </Link>
            </div>
          </div>

          <div
            className="ks-card"
            style={{
              display: 'grid',
              gap: '8px',
              background: '#ECFDF5',
              borderColor: '#BBF7D0',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
              {t.home.safePlatformTitle}
            </h2>
            <p style={{ margin: 0, color: 'var(--ks-text)', lineHeight: 1.5, fontSize: '14px' }}>
              {t.home.safePlatformBody}
            </p>
            <div style={{ marginTop: '4px' }}>
              <Link href="/safety" className="ks-btn ks-btn-outline" style={{ width: '100%' }}>
                {t.footer.safety}
              </Link>
            </div>
          </div>
        </section>

        {/* Dynamic Backend Categories with Compressed Photos */}
        <section style={{ display: 'grid', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
              {t.home.popularCategories}
            </h2>
            <Link
              href="/jobs"
              style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ks-navy)' }}
            >
              {t.common.viewAll} →
            </Link>
          </div>

          {loading ? (
            <LoadingState />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void loadHomeData()} />
          ) : categoryCards.length === 0 ? (
            <EmptyState message={t.home.noCategories} />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: '12px',
              }}
            >
              {categoryCards.map((item) => (
                <Link
                  key={item.id}
                  href={`/jobs?categoryId=${item.id}`}
                  className="ks-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px',
                  }}
                >
                  <CategoryVisual
                    iconKey={item.iconKey}
                    size={58}
                    variant="photo"
                    alt={item.displayName}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        color: 'var(--ks-navy)',
                        fontSize: '15px',
                        lineHeight: 1.3,
                      }}
                    >
                      {item.displayName}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Latest Jobs */}
        <section style={{ display: 'grid', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
              {t.home.latestJobs}
            </h2>
            <Link
              href="/jobs"
              style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ks-navy)' }}
            >
              {t.common.viewAll} →
            </Link>
          </div>

          {loading ? (
            <LoadingState />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void loadHomeData()} />
          ) : latestJobs.length === 0 ? (
            <EmptyState message={t.home.noLatestJobs} ctaLabel={t.nav.findWork} ctaHref="/jobs" />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '14px',
              }}
            >
              {latestJobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          )}
        </section>

        {/* How It Works Summary */}
        <section
          className="ks-card"
          style={{
            background: 'var(--ks-pale-yellow)',
            borderColor: 'var(--ks-yellow)',
            display: 'grid',
            gap: '16px',
          }}
        >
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
              {t.home.howItWorksTitle}
            </h2>
            <Link
              href="/how-it-works"
              className="ks-btn ks-btn-navy"
              style={{ minHeight: '42px', padding: '8px 16px' }}
            >
              {t.nav.howItWorks} →
            </Link>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            {[
              { title: t.home.step1Title, body: t.home.step1Body },
              { title: t.home.step2Title, body: t.home.step2Body },
              { title: t.home.step3Title, body: t.home.step3Body },
            ].map((step) => (
              <div key={step.title} className="ks-card" style={{ display: 'grid', gap: '6px' }}>
                <strong style={{ color: 'var(--ks-navy)', fontSize: '15px' }}>{step.title}</strong>
                <span
                  style={{ fontSize: '13.5px', color: 'var(--ks-text-muted)', lineHeight: 1.5 }}
                >
                  {step.body}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
