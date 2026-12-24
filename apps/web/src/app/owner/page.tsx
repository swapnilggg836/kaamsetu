'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { OwnerAuthGuard, OwnerVerificationPill, useOwnerBusinesses } from '@/components/OwnerShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

interface OwnerJobSummary {
  id: string;
  title: string;
  status: string;
  rateAmount: string | number;
  paymentUnit: string;
  workerCount: number;
  acceptedCount: number;
  village?: { canonicalName: string; marathiName: string | null; hindiName: string | null };
  category?: { iconKey: string | null };
}

interface OwnerAppSummary {
  id: string;
  status: string;
  job: { id: string; title: string };
  worker: { displayName: string; availabilityStatus: string };
}

function OwnerDashboardContent() {
  const { locale, t } = useI18n();
  const {
    token,
    businesses,
    activeBiz,
    selectedBizId,
    setSelectedBizId,
    loading: bizLoading,
    error: bizError,
    reloadBusinesses,
  } = useOwnerBusinesses();

  const [jobs, setJobs] = useState<OwnerJobSummary[]>([]);
  const [apps, setApps] = useState<OwnerAppSummary[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadShopData = useCallback(async () => {
    if (!token || !selectedBizId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setDataError(t.offline.offlineBanner);
      return;
    }
    setLoadingData(true);
    setDataError(null);
    try {
      const [jobsRes, appsRes, notifRes] = await Promise.all([
        apiFetch<OwnerJobSummary[]>(`/businesses/${selectedBizId}/jobs`, { token, locale }),
        apiFetch<{ items: OwnerAppSummary[] }>(`/businesses/${selectedBizId}/applications`, {
          token,
          locale,
        }),
        apiFetch<{ unreadCount: number }>('/me/notifications?limit=1', { token, locale }).catch(
          () => ({ unreadCount: 0 }),
        ),
      ]);
      setJobs(Array.isArray(jobsRes) ? jobsRes : []);
      setApps(Array.isArray(appsRes?.items) ? appsRes.items : []);
      setUnreadCount(notifRes.unreadCount ?? 0);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : t.dashboard.loadError);
    } finally {
      setLoadingData(false);
    }
  }, [token, selectedBizId, locale, t.dashboard.loadError, t.offline.offlineBanner]);

  useEffect(() => {
    if (selectedBizId) {
      void loadShopData();
    }
  }, [selectedBizId, loadShopData]);

  if (bizLoading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <LoadingState />
      </div>
    );
  }

  if (bizError) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <ErrorState message={bizError} onRetry={() => void reloadBusinesses()} />
      </div>
    );
  }

  const activeJobsCount = jobs.filter((j) => j.status === 'ACTIVE').length;
  const acceptedWorkersCount = jobs.reduce((sum, j) => sum + (j.acceptedCount ?? 0), 0);
  const recentJobs = jobs.slice(0, 4);

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      {/* Navy Header with Yellow Wave (matching showcase.png Top-Right Owner Card) */}
      <NavyWaveHeader paddingTop="22px" paddingBottom="20px">
        <div style={{ display: 'grid', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'grid', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', color: 'var(--ks-pale-yellow)', fontWeight: 700 }}>
                  {activeBiz ? activeBiz.name : t.business.portalTitle}
                </span>
                {activeBiz && <OwnerVerificationPill status={activeBiz.verificationStatus} />}
              </div>
              <h1 style={{ margin: 0, fontSize: '23px', lineHeight: 1.25 }}>
                {t.dashboard.greeting}, {t.business.ownerGreeting}!
              </h1>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {businesses.length > 1 && (
                <select
                  aria-label={t.business.selectShopLabel}
                  className="ks-input"
                  value={selectedBizId}
                  onChange={(e) => setSelectedBizId(e.target.value)}
                  style={{ width: 'auto', minHeight: '42px', padding: '6px 10px' }}
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
              <Link
                href="/owner/notifications"
                className="ks-btn ks-btn-outline"
                style={{ minHeight: '42px' }}
              >
                {t.nav.notifications} ({unreadCount})
              </Link>
            </div>
          </div>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '20px' }}>
        {!activeBiz ? (
          <EmptyState
            message={t.business.noBusinessesYet}
            ctaLabel={t.business.registerShopCta}
            ctaHref="/owner/profile"
          />
        ) : (
          <>
            {activeBiz.verificationStatus === 'PENDING' && (
              <div
                className="ks-badge-warn"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <span>{t.business.pendingBadge}</span>
                <Link
                  href="/owner/profile"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '40px' }}
                >
                  {t.nav.businessProfile}
                </Link>
              </div>
            )}

            {(activeBiz.verificationStatus === 'REJECTED' ||
              activeBiz.verificationStatus === 'SUSPENDED') && (
              <div
                className="ks-card"
                style={{
                  background: 'var(--ks-error-bg)',
                  borderColor: '#FECACA',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ color: 'var(--ks-error)', fontWeight: 700 }}>
                  {activeBiz.rejectionReason ??
                    activeBiz.correctionNotes ??
                    t.business.rejectedBadge}
                </span>
                <Link
                  href="/owner/profile"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '40px' }}
                >
                  {t.nav.businessProfile}
                </Link>
              </div>
            )}

            {dataError && <ErrorState message={dataError} onRetry={() => void loadShopData()} />}

            {/* 4 KPI Stat Cards (matching showcase.png Owner Dashboard) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '12px',
              }}
            >
              <Link
                href="/owner/jobs"
                className="ks-card"
                style={{ display: 'grid', gap: '4px', textAlign: 'center' }}
              >
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                  {activeJobsCount}
                </span>
                <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)', fontWeight: 600 }}>
                  {t.business.activeJobs}
                </span>
              </Link>

              <Link
                href="/owner/applicants"
                className="ks-card"
                style={{ display: 'grid', gap: '4px', textAlign: 'center' }}
              >
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                  {apps.length}
                </span>
                <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)', fontWeight: 600 }}>
                  {t.dashboard.totalApplications}
                </span>
              </Link>

              <Link
                href="/owner/applicants"
                className="ks-card"
                style={{ display: 'grid', gap: '4px', textAlign: 'center' }}
              >
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--ks-success)' }}>
                  {acceptedWorkersCount}
                </span>
                <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)', fontWeight: 600 }}>
                  {t.dashboard.filledSlots}
                </span>
              </Link>

              <Link
                href="/owner/jobs"
                className="ks-card"
                style={{ display: 'grid', gap: '4px', textAlign: 'center' }}
              >
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                  {jobs.length}
                </span>
                <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)', fontWeight: 600 }}>
                  {t.business.totalJobs}
                </span>
              </Link>
            </div>

            {/* Primary CTA: + Post New Job */}
            <Link
              href="/owner/post-job"
              className="ks-btn ks-btn-primary"
              style={{ width: '100%', minHeight: '52px', fontSize: '16px', fontWeight: 800 }}
            >
              {t.business.postNewJob}
            </Link>

            {/* Recent Jobs */}
            <section style={{ display: 'grid', gap: '12px' }}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <h2 style={{ margin: 0, fontSize: '19px', color: 'var(--ks-navy)' }}>
                  {t.business.recentJobsTitle}
                </h2>
                <Link
                  href="/owner/jobs"
                  style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ks-navy)' }}
                >
                  {t.common.viewAll} →
                </Link>
              </div>

              {loadingData ? (
                <LoadingState />
              ) : recentJobs.length === 0 ? (
                <EmptyState
                  message={t.jobs.noOwnerJobs}
                  ctaLabel={t.business.postNewJob}
                  ctaHref="/owner/post-job"
                />
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {recentJobs.map((job) => {
                    const jobApps = apps.filter((a) => a.job.id === job.id).length;
                    const villageName = job.village
                      ? locale === 'hi'
                        ? (job.village.hindiName ?? job.village.canonicalName)
                        : locale === 'mr'
                          ? (job.village.marathiName ?? job.village.canonicalName)
                          : job.village.canonicalName
                      : '';
                    return (
                      <article
                        key={job.id}
                        className="ks-card"
                        style={{ display: 'grid', gap: '10px' }}
                      >
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                          <CategoryVisual
                            iconKey={job.category?.iconKey ?? 'store'}
                            size={54}
                            variant="photo"
                            alt={job.title}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong
                              style={{
                                color: 'var(--ks-navy)',
                                fontSize: '16px',
                                display: 'block',
                              }}
                            >
                              {job.title}
                            </strong>
                            <div
                              style={{
                                fontSize: '13px',
                                color: 'var(--ks-text-muted)',
                                marginTop: '2px',
                              }}
                            >
                              {job.workerCount} {t.jobs.workersNeededShort} • {villageName}
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              gap: '6px',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                            }}
                          >
                            <span
                              className="ks-pill"
                              style={{
                                background:
                                  job.status === 'ACTIVE'
                                    ? 'var(--ks-success-bg)'
                                    : 'var(--ks-pale-yellow)',
                                color:
                                  job.status === 'ACTIVE' ? 'var(--ks-success)' : 'var(--ks-navy)',
                              }}
                            >
                              {job.status === 'ACTIVE'
                                ? t.jobs.statusACTIVE
                                : job.status === 'PAUSED'
                                  ? t.jobs.statusPAUSED
                                  : t.jobs.statusCLOSED}
                            </span>
                            <span
                              style={{
                                fontSize: '13px',
                                fontWeight: 700,
                                color: 'var(--ks-success)',
                              }}
                            >
                              ₹{job.rateAmount}/{job.paymentUnit}
                            </span>
                          </div>
                          <Link
                            href={`/owner/applicants?jobId=${job.id}`}
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: 'var(--ks-navy)',
                              textDecoration: 'underline',
                            }}
                          >
                            {t.nav.applicants} ({jobApps})
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default function OwnerDashboardPage() {
  return (
    <OwnerAuthGuard>
      <OwnerDashboardContent />
    </OwnerAuthGuard>
  );
}
