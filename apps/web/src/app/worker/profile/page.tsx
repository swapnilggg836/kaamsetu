'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Locale, UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { CategoryVisual } from '@/components/CategoryVisual';
import { SUPPORTED_LOCALES, useI18n } from '@/components/I18nProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { WorkerProfileForm } from '@/components/WorkerProfileForm';
import { ApiCategoryItem, apiFetch } from '@/lib/api';

interface WorkerProfileView {
  id: string;
  displayName: string;
  experienceLevel: 'FRESHER' | 'EXPERIENCED';
  availabilityStatus: 'AVAILABLE' | 'BUSY' | 'INACTIVE';
  village: {
    canonicalName: string;
    marathiName: string | null;
    hindiName: string | null;
  } | null;
  skillCategoryIds: string[];
}

const LOCALE_LABELS: Record<Locale, string> = {
  mr: 'मराठी',
  hi: 'हिन्दी',
  en: 'English',
};

export default function WorkerProfilePage() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { token, user, loading: authLoading, logout, refreshAuth } = useAuth();

  const [profile, setProfile] = useState<WorkerProfileView | null>(null);
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deletionMsg, setDeletionMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.WORKER) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [prof, cats] = await Promise.all([
        apiFetch<WorkerProfileView | null>('/me/worker-profile', { token, locale }),
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
      ]);
      setProfile(prof);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.WORKER) {
      void loadProfile();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadProfile]);

  const handleLanguageSwitch = async (loc: Locale) => {
    setLocale(loc);
    if (!token) return;
    await apiFetch('/me', {
      method: 'PATCH',
      token,
      locale: loc,
      body: JSON.stringify({ preferredLanguage: loc }),
    }).catch(() => undefined);
    await refreshAuth();
  };

  const handleRequestDeletion = async () => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      return;
    }
    setDeleteBusy(true);
    try {
      await apiFetch('/me/deletion-request', {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({ reason: 'User requested deletion from profile' }),
      });
      await logout();
      setDeletionMsg(t.reports.deletionRequestedMsg);
      setConfirmDelete(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '760px' }}>
        <LoadingState />
      </div>
    );
  }

  if (deletionMsg) {
    return (
      <div className="ks-container" style={{ padding: '32px 16px', maxWidth: '520px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '14px', textAlign: 'center' }}>
          <div className="ks-badge-warn">{deletionMsg}</div>
          <Link href="/" className="ks-btn ks-btn-primary">
            {t.common.home}
          </Link>
        </div>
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

  const flatCats = categories.flatMap((c) => [c, ...c.children]);
  const selectedSkills = profile
    ? flatCats.filter((c) => profile.skillCategoryIds.includes(c.id))
    : [];
  const villageDisplay = profile?.village
    ? locale === 'hi'
      ? (profile.village.hindiName ?? profile.village.canonicalName)
      : locale === 'mr'
        ? (profile.village.marathiName ?? profile.village.canonicalName)
        : profile.village.canonicalName
    : t.common.yeolaNotice;
  const initials = profile?.displayName ? profile.displayName.slice(0, 2).toUpperCase() : 'KS';

  return (
    <div
      className="ks-container"
      style={{ padding: '20px 16px 32px', maxWidth: '780px', display: 'grid', gap: '18px' }}
    >
      {error && <ErrorState message={error} onRetry={() => void loadProfile()} />}

      {editing ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="ks-btn ks-btn-outline"
              onClick={() => {
                setEditing(false);
                void loadProfile();
              }}
            >
              {t.worker.viewModeBtn}
            </button>
          </div>
          <WorkerProfileForm mode="profile" />
        </>
      ) : !profile ? (
        <EmptyState
          message={t.dashboard.profileIncomplete}
          ctaLabel={t.dashboard.completeProfileCta}
          ctaHref="/worker/setup"
        />
      ) : (
        <>
          {/* Profile View Card */}
          <div
            className="ks-card"
            style={{
              background: 'linear-gradient(135deg, #17324D 0%, #23496D 100%)',
              color: '#FFFFFF',
              borderBottom: '4px solid var(--ks-yellow)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '62px',
                  height: '62px',
                  borderRadius: '50%',
                  background: 'var(--ks-yellow)',
                  color: 'var(--ks-navy)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '20px',
                  fontWeight: 800,
                }}
              >
                {initials}
              </div>
              <div>
                <h1 style={{ margin: '0 0 4px', fontSize: '22px' }}>{profile.displayName}</h1>
                <div style={{ fontSize: '13px', color: 'var(--ks-pale-yellow)' }}>
                  {user.mobileMasked} • {villageDisplay}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="ks-btn ks-btn-primary"
              onClick={() => setEditing(true)}
            >
              {t.worker.editModeBtn}
            </button>
          </div>

          <div className="ks-card" style={{ display: 'grid', gap: '16px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span
                className="ks-pill"
                style={{ background: 'var(--ks-success-bg)', color: 'var(--ks-success)' }}
              >
                {profile.availabilityStatus === 'AVAILABLE'
                  ? t.worker.available
                  : profile.availabilityStatus === 'BUSY'
                    ? t.worker.busy
                    : t.worker.inactive}
              </span>
              <span
                className="ks-pill"
                style={{ background: 'var(--ks-pale-yellow)', color: 'var(--ks-navy)' }}
              >
                {profile.experienceLevel === 'EXPERIENCED'
                  ? t.worker.experienced
                  : t.worker.fresher}
              </span>
            </div>

            <div>
              <strong style={{ display: 'block', marginBottom: '8px', color: 'var(--ks-navy)' }}>
                {t.worker.skillsLabel} ({selectedSkills.length})
              </strong>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {selectedSkills.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 12px',
                      borderRadius: '12px',
                      background: 'var(--ks-bg)',
                      border: '1px solid var(--ks-border)',
                    }}
                  >
                    <CategoryVisual
                      iconKey={s.iconKey}
                      size={32}
                      variant="photo"
                      alt={s.displayName}
                    />
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ks-navy)' }}>
                      {s.displayName}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Language Selector */}
            <div>
              <strong style={{ display: 'block', marginBottom: '8px', color: 'var(--ks-navy)' }}>
                {t.worker.languagePreference}
              </strong>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: '8px',
                }}
              >
                {SUPPORTED_LOCALES.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => void handleLanguageSwitch(loc)}
                    className={`ks-btn ${locale === loc ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                    style={{ minHeight: '44px' }}
                  >
                    {LOCALE_LABELS[loc]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Account & Safety Actions */}
          <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
            <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>
              {t.worker.accountActionsTitle}
            </strong>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link href="/worker/help" className="ks-btn ks-btn-outline">
                {t.worker.helpLinkBtn}
              </Link>
              <button
                type="button"
                className="ks-btn ks-btn-navy"
                onClick={async () => {
                  await logout();
                  router.push('/');
                }}
              >
                {t.nav.logout}
              </button>
            </div>

            {confirmDelete ? (
              <div
                style={{
                  background: 'var(--ks-error-bg)',
                  border: '1px solid #FECACA',
                  borderRadius: '12px',
                  padding: '12px',
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '13px', color: 'var(--ks-error)', fontWeight: 700 }}>
                  {t.worker.deleteAccountWarning}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    disabled={deleteBusy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    className="ks-btn"
                    style={{ background: 'var(--ks-error)', color: '#FFFFFF' }}
                    disabled={deleteBusy}
                    onClick={() => void handleRequestDeletion()}
                  >
                    {deleteBusy ? t.common.loading : t.worker.deleteAccountConfirmBtn}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ color: 'var(--ks-error)', borderColor: '#FECACA' }}
                  onClick={() => setConfirmDelete(true)}
                >
                  {t.reports.requestAccountDeletion}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
