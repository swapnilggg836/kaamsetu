'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Locale, UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from './AuthProvider';
import { CategoryVisual } from './CategoryVisual';
import { SUPPORTED_LOCALES, useI18n } from './I18nProvider';
import { ErrorState, LoadingState } from './ScreenState';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

interface WorkerProfileData {
  id: string;
  displayName: string;
  villageId: string | null;
  experienceLevel: 'FRESHER' | 'EXPERIENCED';
  availabilityStatus: 'AVAILABLE' | 'BUSY' | 'INACTIVE';
  photoKey: string | null;
  isAdultConfirmed?: boolean;
  skillCategoryIds: string[];
}

const LOCALE_LABELS: Record<Locale, string> = {
  mr: 'मराठी',
  hi: 'हिन्दी',
  en: 'English',
};

export function WorkerProfileForm({ mode }: { mode: 'setup' | 'profile' }) {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { token, user, loading: authLoading, refreshAuth } = useAuth();

  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [villageId, setVillageId] = useState('');
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [experienceLevel, setExperienceLevel] = useState<'FRESHER' | 'EXPERIENCED'>('FRESHER');
  const [availabilityStatus, setAvailabilityStatus] = useState<'AVAILABLE' | 'BUSY' | 'INACTIVE'>(
    'AVAILABLE',
  );
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);

  const loadData = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.WORKER) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [cats, vs, profile] = await Promise.all([
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        apiFetch<ApiVillageItem[]>('/service-area/villages', { locale }),
        apiFetch<WorkerProfileData | null>('/me/worker-profile', { token, locale }),
      ]);
      setCategories(cats);
      setVillages(vs);
      if (profile && typeof profile.id === 'string') {
        setDisplayName(profile.displayName ?? '');
        setVillageId(profile.villageId ?? vs[0]?.id ?? '');
        setSkillIds(Array.isArray(profile.skillCategoryIds) ? profile.skillCategoryIds : []);
        setExperienceLevel(profile.experienceLevel ?? 'FRESHER');
        setAvailabilityStatus(profile.availabilityStatus ?? 'AVAILABLE');
        setPhotoKey(profile.photoKey ?? null);
        setIsAdultConfirmed(Boolean(profile.isAdultConfirmed));
      } else if (vs[0]) {
        setVillageId((prev) => prev || vs[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR]);

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.WORKER) {
      void loadData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadData]);

  const handlePhotoChange = async (file: File | undefined) => {
    if (!file || !token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveError(t.offline.offlineBanner);
      return;
    }
    setSaveError(null);
    try {
      const preview = URL.createObjectURL(file);
      setPhotoPreviewUrl(preview);
      const res = await apiFetch<{ key: string }>('/me/photo/upload-url', {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({
          contentType: (['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
            ? file.type
            : 'image/jpeg') as 'image/jpeg' | 'image/png' | 'image/webp',
          sizeBytes: Math.min(Math.max(file.size, 1024), 2 * 1024 * 1024),
          fileName: file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'avatar.jpg',
        }),
      });
      setPhotoKey(res.key);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    }
  };

  const toggleSkill = (id: string) => {
    setSkillIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveError(t.offline.offlineBanner);
      return;
    }
    if (!isAdultConfirmed) {
      setSaveError(t.worker.age18RequiredError);
      return;
    }
    setSaveError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await apiFetch('/me', {
        method: 'PATCH',
        token,
        locale,
        body: JSON.stringify({ preferredLanguage: locale }),
      });
      await apiFetch('/me/worker-profile', {
        method: 'PUT',
        token,
        locale,
        body: JSON.stringify({
          displayName,
          villageId,
          skillCategoryIds: skillIds,
          experienceLevel,
          availabilityStatus,
          isAdultConfirmed,
          ...(photoKey !== null ? { photoKey } : {}),
        }),
      });
      setSavedMsg(t.worker.profileSaved);
      await refreshAuth();
      if (mode === 'setup') {
        router.push('/worker');
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '720px' }}>
        <LoadingState />
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '520px' }}>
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

  if (loadError) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '720px' }}>
        <ErrorState message={loadError} onRetry={() => void loadData()} />
      </div>
    );
  }

  const allSkills = categories.flatMap((c) => [c, ...c.children]);
  const safeDisplayName = typeof displayName === 'string' ? displayName : '';
  const initials = safeDisplayName.trim() ? safeDisplayName.trim().slice(0, 2).toUpperCase() : 'KS';

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      <div
        className="ks-card"
        style={{
          background: 'linear-gradient(135deg, #17324D 0%, #23496D 100%)',
          color: '#FFFFFF',
          borderBottom: '4px solid var(--ks-yellow)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: '22px' }}>
            {mode === 'setup' ? t.worker.setupTitle : t.worker.profileTitle}
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--ks-pale-yellow)' }}>
            {mode === 'setup' ? t.worker.setupSubtitle : t.worker.noResumeNote}
          </p>
        </div>
        <Link href="/worker" className="ks-btn ks-btn-outline">
          ← {t.common.back}
        </Link>
      </div>

      {savedMsg && (
        <div
          role="status"
          style={{
            background: 'var(--ks-success-bg)',
            color: 'var(--ks-success)',
            border: '1px solid #BBF7D0',
            borderRadius: '12px',
            padding: '12px 16px',
            fontWeight: 700,
          }}
        >
          {savedMsg}
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          style={{
            background: 'var(--ks-error-bg)',
            color: 'var(--ks-error)',
            border: '1px solid #FECACA',
            borderRadius: '12px',
            padding: '12px 16px',
            fontWeight: 700,
          }}
        >
          {saveError}
        </div>
      )}

      <div className="ks-card" style={{ display: 'grid', gap: '18px' }}>
        {/* Optional Photo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '50%',
              background: 'var(--ks-pale-yellow)',
              color: 'var(--ks-navy)',
              border: '2px solid var(--ks-yellow)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              fontWeight: 800,
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            {photoPreviewUrl ? (
              <img
                src={photoPreviewUrl}
                alt={displayName || t.worker.photoOptionalLabel}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              initials
            )}
          </div>
          <div style={{ display: 'grid', gap: '6px', flex: '1 1 200px' }}>
            <strong style={{ color: 'var(--ks-navy)', fontSize: '14px' }}>
              {t.worker.photoOptionalLabel}
            </strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label
                className="ks-btn ks-btn-outline"
                style={{ cursor: 'pointer', minHeight: '42px' }}
              >
                {t.worker.photoUploadBtn}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => void handlePhotoChange(e.target.files?.[0])}
                />
              </label>
              {photoKey && (
                <span
                  className="ks-pill"
                  style={{ background: 'var(--ks-success-bg)', color: 'var(--ks-success)' }}
                >
                  ✓ {t.worker.photoUploadedBadge}
                </span>
              )}
            </div>
            <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
              {t.worker.photoSafetyHint}
            </span>
          </div>
        </div>

        {/* Name */}
        <div>
          <label
            htmlFor="worker-name-input"
            style={{
              display: 'block',
              marginBottom: '6px',
              fontWeight: 700,
              color: 'var(--ks-navy)',
            }}
          >
            {t.worker.displayName} *
          </label>
          <input
            id="worker-name-input"
            className="ks-input"
            placeholder={t.worker.displayName}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        {/* Village */}
        <div>
          <label
            htmlFor="worker-village-select"
            style={{
              display: 'block',
              marginBottom: '6px',
              fontWeight: 700,
              color: 'var(--ks-navy)',
            }}
          >
            {t.worker.selectVillage} *
          </label>
          <select
            id="worker-village-select"
            className="ks-input"
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
          >
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {locale === 'hi'
                  ? (v.hindiName ?? v.canonicalName)
                  : locale === 'mr'
                    ? (v.marathiName ?? v.canonicalName)
                    : v.canonicalName}
              </option>
            ))}
          </select>
        </div>

        {/* Language */}
        <div>
          <label
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 700,
              color: 'var(--ks-navy)',
            }}
          >
            {t.worker.languagePreference}
          </label>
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
                onClick={() => setLocale(loc)}
                className={`ks-btn ${locale === loc ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                style={{ minHeight: '44px', padding: '8px 6px', fontSize: '14px' }}
              >
                {LOCALE_LABELS[loc]}
              </button>
            ))}
          </div>
        </div>

        {/* Skills as Illustrated Picture Tiles */}
        <div>
          <strong style={{ display: 'block', marginBottom: '10px', color: 'var(--ks-navy)' }}>
            {t.worker.selectSkills} ({skillIds.length})
          </strong>
          {allSkills.length === 0 ? (
            <div className="ks-badge-warn">{t.home.noCategories}</div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                gap: '10px',
              }}
            >
              {allSkills.map((item) => {
                const selected = skillIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSkill(item.id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px 10px',
                      borderRadius: '14px',
                      border: selected ? '2px solid var(--ks-navy)' : '1px solid var(--ks-border)',
                      background: selected ? 'var(--ks-pale-yellow)' : 'var(--ks-surface)',
                      cursor: 'pointer',
                      textAlign: 'center',
                      position: 'relative',
                      minHeight: '112px',
                    }}
                  >
                    {selected && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '6px',
                          right: '6px',
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          background: 'var(--ks-navy)',
                          color: '#FFFFFF',
                          fontSize: '11px',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        ✓
                      </span>
                    )}
                    <CategoryVisual
                      iconKey={item.iconKey}
                      size={56}
                      variant="photo"
                      alt={item.displayName}
                    />
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: selected ? 700 : 600,
                        color: 'var(--ks-navy)',
                        lineHeight: 1.25,
                      }}
                    >
                      {item.displayName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Experience & Availability */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
          }}
        >
          <div>
            <label
              htmlFor="worker-experience-select"
              style={{
                display: 'block',
                marginBottom: '6px',
                fontWeight: 700,
                color: 'var(--ks-navy)',
              }}
            >
              {t.worker.experienceLabel}
            </label>
            <select
              id="worker-experience-select"
              className="ks-input"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as 'FRESHER' | 'EXPERIENCED')}
            >
              <option value="FRESHER">{t.worker.fresher}</option>
              <option value="EXPERIENCED">{t.worker.experienced}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="worker-availability-select"
              style={{
                display: 'block',
                marginBottom: '6px',
                fontWeight: 700,
                color: 'var(--ks-navy)',
              }}
            >
              {t.worker.availabilityLabel}
            </label>
            <select
              id="worker-availability-select"
              className="ks-input"
              value={availabilityStatus}
              onChange={(e) =>
                setAvailabilityStatus(e.target.value as 'AVAILABLE' | 'BUSY' | 'INACTIVE')
              }
            >
              <option value="AVAILABLE">{t.worker.available}</option>
              <option value="BUSY">{t.worker.busy}</option>
              <option value="INACTIVE">{t.worker.inactive}</option>
            </select>
          </div>
        </div>

        {/* 18+ Age Confirmation */}
        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            background: isAdultConfirmed ? 'var(--ks-success-bg)' : 'var(--ks-pale-yellow)',
            border: `1px solid ${isAdultConfirmed ? '#86EFAC' : 'var(--ks-yellow)'}`,
            borderRadius: '12px',
            padding: '12px 14px',
            cursor: 'pointer',
            fontWeight: 600,
            color: 'var(--ks-navy)',
          }}
        >
          <input
            id="worker-age-18-checkbox"
            type="checkbox"
            checked={isAdultConfirmed}
            onChange={(e) => setIsAdultConfirmed(e.target.checked)}
            style={{ width: '20px', height: '20px', marginTop: '2px', flexShrink: 0 }}
          />
          <span>{t.worker.age18ConfirmLabel}</span>
        </label>

        <button
          type="button"
          className="ks-btn ks-btn-primary"
          style={{ width: '100%', minHeight: '52px', fontSize: '16px' }}
          disabled={saving || displayName.trim().length < 2 || !villageId || !isAdultConfirmed}
          onClick={() => void handleSave()}
        >
          {saving ? t.common.loading : mode === 'setup' ? t.worker.completeSetupCta : t.common.save}
        </button>
      </div>
    </div>
  );
}
