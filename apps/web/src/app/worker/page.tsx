'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { JobCard, JobCardData } from '@/components/JobCard';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { ApiCategoryItem, apiFetch } from '@/lib/api';

interface WorkerProfileSummary {
  id: string;
  displayName: string;
  availabilityStatus: 'AVAILABLE' | 'BUSY' | 'INACTIVE';
  village: {
    id: string;
    canonicalName: string;
    marathiName: string | null;
    hindiName: string | null;
  } | null;
}

export default function WorkerDashboardPage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [profile, setProfile] = useState<WorkerProfileSummary | null>(null);
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [jobs, setJobs] = useState<JobCardData[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [appCount, setAppCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.WORKER) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [cats, jobRes, prof, apps, notif, savedList] = await Promise.all([
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        apiFetch<{ items: JobCardData[] }>(`/jobs/search?locale=${locale}&limit=6`, { locale }),
        apiFetch<WorkerProfileSummary | null>('/me/worker-profile', { token, locale }),
        apiFetch<Array<{ id: string }>>('/me/applications', { token, locale }),
        apiFetch<{ unreadCount: number }>('/me/notifications?limit=1', { token, locale }),
        apiFetch<Array<{ id: string }>>(`/me/saved-jobs?locale=${locale}`, { token, locale }).catch(
          () => [],
        ),
      ]);
      setCategories(cats);
      setJobs(jobRes.items);
      setProfile(prof && typeof prof.id === 'string' ? prof : null);
      setAppCount(apps.length);
      setUnreadCount(notif.unreadCount);
      setSavedIds(Array.isArray(savedList) ? savedList.map((j) => j.id) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.dashboard.loadError);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.dashboard.loadError, t.offline.offlineBanner]);

  const toggleSave = async (jobId: string) => {
    if (!token) return;
    const isSaved = savedIds.includes(jobId);
    try {
      await apiFetch(`/me/saved-jobs/${jobId}`, {
        method: isSaved ? 'DELETE' : 'POST',
        token,
        locale,
      });
      setSavedIds((prev) => (isSaved ? prev.filter((id) => id !== jobId) : [...prev, jobId]));
    } catch {
      // ignore transient toggle error
    }
  };

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.WORKER) {
      void loadDashboard();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadDashboard]);

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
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

  const villageDisplay = profile?.village
    ? locale === 'hi'
      ? (profile.village.hindiName ?? profile.village.canonicalName)
      : locale === 'mr'
        ? (profile.village.marathiName ?? profile.village.canonicalName)
        : profile.village.canonicalName
    : t.common.yeolaNotice;

  const initials = profile?.displayName ? profile.displayName.slice(0, 2).toUpperCase() : 'KS';
  const topCategories = categories.flatMap((c) => [c, ...c.children]).slice(0, 8);

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      {/* Screen 3 Showcase Top Banner with Navy + Yellow Wave */}
      <NavyWaveHeader paddingTop="22px" paddingBottom="20px">
        <div style={{ display: 'grid', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'var(--ks-yellow)',
                  color: 'var(--ks-navy)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '18px',
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
              <div>
                <div
                  style={{ fontSize: '12px', color: 'var(--ks-pale-yellow)', marginBottom: '2px' }}
                >
                  {villageDisplay}
                </div>
                <h1 style={{ margin: 0, fontSize: '22px', lineHeight: 1.2 }}>
                  {t.dashboard.greeting}
                  {profile?.displayName ? `, ${profile.displayName}!` : '!'}
                </h1>
                <div
                  style={{
                    marginTop: '6px',
                    display: 'flex',
                    gap: '8px',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                  }}
                >
                  <span
                    className="ks-pill"
                    style={{
                      background: profile ? 'var(--ks-success-bg)' : 'var(--ks-pale-yellow)',
                      color: profile ? 'var(--ks-success)' : 'var(--ks-navy)',
                    }}
                  >
                    {profile ? `✓ ${t.dashboard.profileComplete}` : t.dashboard.profileIncomplete}
                  </span>
                </div>
              </div>
            </div>

            <Link
              href={profile ? '/worker/profile' : '/worker/setup'}
              className="ks-btn ks-btn-primary"
              style={{ minHeight: '44px' }}
            >
              {profile ? t.worker.viewEditProfile : t.dashboard.completeProfileCta}
            </Link>
          </div>

          {/* Showcase Search Bar */}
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
              boxShadow: '0 4px 14px rgba(15, 36, 56, 0.25)',
            }}
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.dashboard.searchPrompt}
              aria-label={t.dashboard.searchPrompt}
              className="ks-input"
              style={{ border: 'none', minHeight: '44px', flex: 1 }}
            />
            <button type="submit" className="ks-btn ks-btn-primary" style={{ minHeight: '44px' }}>
              {t.common.search}
            </button>
          </form>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '20px' }}>
        {error && <ErrorState message={error} onRetry={() => void loadDashboard()} />}

        {/* 4 Quick Action Cards: Find Work, My Applications, Saved Jobs, Notifications */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '12px',
          }}
        >
          <Link
            href="/jobs"
            className="ks-card"
            style={{
              display: 'grid',
              gap: '6px',
              background: '#EFF6FF',
              borderColor: '#BFDBFE',
            }}
          >
            <span style={{ fontWeight: 800, color: 'var(--ks-navy)', fontSize: '15px' }}>
              {t.jobs.searchTitle}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
              {t.dashboard.quickFindWorkDesc}
            </span>
          </Link>

          <Link
            href="/applications"
            className="ks-card"
            style={{
              display: 'grid',
              gap: '6px',
              background: 'var(--ks-pale-yellow)',
              borderColor: 'var(--ks-yellow)',
            }}
          >
            <span style={{ fontWeight: 800, color: 'var(--ks-navy)', fontSize: '15px' }}>
              {t.applications.myApplicationsTitle} ({appCount})
            </span>
            <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
              {t.dashboard.quickAppsDesc}
            </span>
          </Link>

          <Link
            href="/saved-jobs"
            className="ks-card"
            style={{
              display: 'grid',
              gap: '6px',
              background: '#FEF3C7',
              borderColor: '#FDE68A',
            }}
          >
            <span style={{ fontWeight: 800, color: 'var(--ks-navy)', fontSize: '15px' }}>
              {t.dashboard.savedJobsCard}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
              {t.dashboard.quickSavedDesc}
            </span>
          </Link>

          <Link
            href="/notifications"
            className="ks-card"
            style={{
              display: 'grid',
              gap: '6px',
              background: '#ECFDF5',
              borderColor: '#A7F3D0',
            }}
          >
            <span style={{ fontWeight: 800, color: 'var(--ks-navy)', fontSize: '15px' }}>
              {t.notifications.inboxTitle} ({unreadCount})
            </span>
            <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
              {t.dashboard.quickAlertsDesc}
            </span>
          </Link>
        </div>

        {/* Work Categories Picture Cards */}
        <section style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
              {t.dashboard.workCategories}
            </h2>
            <Link
              href="/jobs"
              style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ks-navy)' }}
            >
              {t.common.viewAll} →
            </Link>
          </div>

          {topCategories.length === 0 ? (
            <EmptyState message={t.home.noCategories} />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))',
                gap: '10px',
              }}
            >
              {topCategories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/jobs?categoryId=${cat.id}`}
                  className="ks-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '14px 10px',
                    textAlign: 'center',
                  }}
                >
                  <CategoryVisual
                    iconKey={cat.iconKey}
                    size={56}
                    variant="photo"
                    alt={cat.displayName}
                  />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ks-navy)' }}>
                    {cat.displayName}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recommended Work in Yeola */}
        <section style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
              {t.dashboard.recommendedJobs}
            </h2>
            <Link
              href="/jobs"
              style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ks-navy)' }}
            >
              {t.common.viewAll} →
            </Link>
          </div>

          {jobs.length === 0 ? (
            <EmptyState message={t.jobs.noResults} ctaLabel={t.jobs.searchTitle} ctaHref="/jobs" />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '12px',
              }}
            >
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  rightAction={
                    <button
                      type="button"
                      onClick={() => void toggleSave(job.id)}
                      className="ks-btn ks-btn-outline"
                      style={{ minHeight: '34px', padding: '4px 10px', fontSize: '12px' }}
                    >
                      {savedIds.includes(job.id)
                        ? `★ ${t.dashboard.unsaveJobBtn}`
                        : `☆ ${t.dashboard.saveJobBtn}`}
                    </button>
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
