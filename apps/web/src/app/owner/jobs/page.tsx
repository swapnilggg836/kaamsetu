'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { OwnerAuthGuard, useOwnerBusinesses } from '@/components/OwnerShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

type JobFilter = 'ALL' | 'ACTIVE' | 'PAUSED' | 'CLOSED';

interface OwnerJobRow {
  id: string;
  title: string;
  status: string;
  rateAmount: string | number;
  paymentUnit: string;
  workerCount: number;
  acceptedCount: number;
  createdAt: string;
  village?: { canonicalName: string; marathiName: string | null; hindiName: string | null };
  category?: { iconKey: string | null };
}

function OwnerJobsContent() {
  const { locale, t } = useI18n();
  const {
    token,
    activeBiz,
    selectedBizId,
    loading: bizLoading,
    error: bizError,
    reloadBusinesses,
  } = useOwnerBusinesses();

  const [jobs, setJobs] = useState<OwnerJobRow[]>([]);
  const [filter, setFilter] = useState<JobFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    if (!token || !selectedBizId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<OwnerJobRow[]>(`/businesses/${selectedBizId}/jobs`, {
        token,
        locale,
      });
      setJobs(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, selectedBizId, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!bizLoading && selectedBizId) {
      void loadJobs();
    } else if (!bizLoading) {
      setLoading(false);
    }
  }, [bizLoading, selectedBizId, loadJobs]);

  const changeStatus = async (jobId: string, action: 'pause' | 'resume' | 'close') => {
    if (!token) return;
    if (action === 'close' && !window.confirm(t.jobs.confirmClosePrompt)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionMsg(t.offline.offlineBanner);
      return;
    }
    setBusyJobId(jobId);
    setActionMsg(null);
    try {
      await apiFetch(`/jobs/${jobId}/${action}`, { method: 'POST', token, locale });
      await loadJobs();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusyJobId(null);
    }
  };

  if (bizLoading || loading) {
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

  const tabs: Array<{ key: JobFilter; label: string; count: number }> = [
    { key: 'ALL', label: t.jobs.filterAll, count: jobs.length },
    {
      key: 'ACTIVE',
      label: t.jobs.statusACTIVE,
      count: jobs.filter((j) => j.status === 'ACTIVE').length,
    },
    {
      key: 'PAUSED',
      label: t.jobs.statusPAUSED,
      count: jobs.filter((j) => j.status === 'PAUSED').length,
    },
    {
      key: 'CLOSED',
      label: t.jobs.statusCLOSED,
      count: jobs.filter((j) => j.status === 'CLOSED').length,
    },
  ];

  const filtered = filter === 'ALL' ? jobs : jobs.filter((j) => j.status === filter);

  return (
    <div style={{ display: 'grid', gap: '18px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="20px" paddingBottom="16px">
        <div style={{ display: 'grid', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <h1 style={{ margin: 0, fontSize: '22px' }}>
              {t.nav.myJobs} ({jobs.length})
            </h1>
            <Link
              href="/owner/post-job"
              className="ks-btn ks-btn-primary"
              style={{ minHeight: '42px' }}
            >
              {t.business.postNewJob}
            </Link>
          </div>

          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {tabs.map((tb) => (
              <button
                key={tb.key}
                type="button"
                onClick={() => setFilter(tb.key)}
                className="ks-btn"
                style={{
                  minHeight: '40px',
                  padding: '6px 14px',
                  fontSize: '13px',
                  whiteSpace: 'nowrap',
                  background: filter === tb.key ? 'var(--ks-yellow)' : '#23496D',
                  color: filter === tb.key ? 'var(--ks-navy)' : '#FFFFFF',
                }}
              >
                {tb.label} ({tb.count})
              </button>
            ))}
          </div>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '920px', display: 'grid', gap: '14px' }}>
        {actionMsg && <div className="ks-badge-warn">{actionMsg}</div>}
        {!activeBiz ? (
          <EmptyState
            message={t.business.noBusinessesYet}
            ctaLabel={t.business.registerShopCta}
            ctaHref="/owner/profile"
          />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadJobs()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={t.jobs.noOwnerJobs}
            ctaLabel={t.business.postNewJob}
            ctaHref="/owner/post-job"
          />
        ) : (
          filtered.map((job) => {
            const villageName = job.village
              ? locale === 'hi'
                ? (job.village.hindiName ?? job.village.canonicalName)
                : locale === 'mr'
                  ? (job.village.marathiName ?? job.village.canonicalName)
                  : job.village.canonicalName
              : '';
            const busy = busyJobId === job.id;

            return (
              <article key={job.id} className="ks-card" style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <CategoryVisual
                    iconKey={job.category?.iconKey ?? 'store'}
                    size={58}
                    variant="photo"
                    alt={job.title}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong style={{ fontSize: '17px', color: 'var(--ks-navy)' }}>
                        {job.title}
                      </strong>
                      <span
                        className="ks-pill"
                        style={{
                          background:
                            job.status === 'ACTIVE'
                              ? 'var(--ks-success-bg)'
                              : job.status === 'PAUSED'
                                ? 'var(--ks-pale-yellow)'
                                : '#E2E8F0',
                          color:
                            job.status === 'ACTIVE'
                              ? 'var(--ks-success)'
                              : job.status === 'PAUSED'
                                ? '#92400E'
                                : '#475569',
                        }}
                      >
                        {job.status}
                      </span>
                    </div>
                    <div
                      style={{ fontSize: '13px', color: 'var(--ks-text-muted)', marginTop: '4px' }}
                    >
                      {villageName} • {t.dashboard.filledSlots}: {job.acceptedCount}/
                      {job.workerCount}
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        fontWeight: 800,
                        color: 'var(--ks-success)',
                        fontSize: '15px',
                      }}
                    >
                      ₹{job.rateAmount} / {job.paymentUnit}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Link
                    href={`/owner/applicants?jobId=${job.id}`}
                    className="ks-btn ks-btn-primary"
                  >
                    {t.nav.applicants}
                  </Link>
                  <Link href={`/owner/post-job?edit=${job.id}`} className="ks-btn ks-btn-outline">
                    {t.jobs.editJobTitle}
                  </Link>
                  {job.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void changeStatus(job.id, 'pause')}
                      className="ks-btn ks-btn-outline"
                    >
                      {t.jobs.pauseJob}
                    </button>
                  )}
                  {job.status === 'PAUSED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void changeStatus(job.id, 'resume')}
                      className="ks-btn ks-btn-navy"
                    >
                      {t.jobs.resumeJob}
                    </button>
                  )}
                  {job.status !== 'CLOSED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void changeStatus(job.id, 'close')}
                      className="ks-btn ks-btn-outline"
                      style={{ color: 'var(--ks-error)', borderColor: '#FECACA' }}
                    >
                      {t.jobs.closeJob}
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function OwnerJobsPage() {
  return (
    <OwnerAuthGuard>
      <OwnerJobsContent />
    </OwnerAuthGuard>
  );
}
