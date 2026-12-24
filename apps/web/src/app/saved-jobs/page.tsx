'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { JobCard, JobCardData } from '@/components/JobCard';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

export default function SavedJobsPage() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<JobCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.WORKER) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<JobCardData[]>(`/me/saved-jobs?locale=${locale}`, {
        token,
        locale,
      });
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.WORKER) {
      void loadSaved();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadSaved]);

  const handleUnsave = async (jobId: string) => {
    if (!token) return;
    setRemovingId(jobId);
    try {
      await apiFetch(`/me/saved-jobs/${jobId}`, {
        method: 'DELETE',
        token,
        locale,
      });
      setItems((prev) => prev.filter((item) => item.id !== jobId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setRemovingId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '880px' }}>
        <LoadingState />
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '480px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
          <p style={{ margin: 0 }}>{t.errors.UNAUTHORIZED}</p>
          <Link href="/login" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== UserRole.WORKER) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '520px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
          <p style={{ margin: 0 }}>{t.dashboard.wrongRoleNotice}</p>
          <Link href={getDashboardPathForRole(user.role)} className="ks-btn ks-btn-primary">
            {t.dashboard.goToMyDashboard}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '18px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="20px" paddingBottom="16px">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '22px' }}>
            {t.dashboard.savedJobsCard} ({items.length})
          </h1>
          <Link href="/jobs" className="ks-btn ks-btn-primary" style={{ minHeight: '42px' }}>
            {t.jobs.searchTitle} →
          </Link>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '14px', maxWidth: '920px' }}>
        {error ? (
          <ErrorState message={error} onRetry={() => void loadSaved()} />
        ) : items.length === 0 ? (
          <EmptyState
            message={t.dashboard.savedJobsEmpty}
            ctaLabel={t.jobs.searchTitle}
            ctaHref="/jobs"
          />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '14px',
            }}
          >
            {items.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                rightAction={
                  <button
                    type="button"
                    disabled={removingId === job.id}
                    onClick={() => void handleUnsave(job.id)}
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '36px', padding: '4px 10px', fontSize: '12px' }}
                  >
                    ★ {t.dashboard.unsaveJobBtn}
                  </button>
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
