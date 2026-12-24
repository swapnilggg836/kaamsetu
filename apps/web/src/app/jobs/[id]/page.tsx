'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PaymentType, UserRole, WorkMode } from '@kaamsetu/shared';
import { useAuth } from '@/components/AuthProvider';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

interface JobDetail {
  id: string;
  title: string;
  description: string;
  workerCount: number;
  remainingSlots: number;
  paymentType: PaymentType;
  rateAmount: number;
  currency: string;
  paymentUnit: string;
  workMode: WorkMode;
  startDate: string | null;
  deadlineAt: string | null;
  shiftDetails: string | null;
  publishedAt: string | null;
  business: {
    id: string;
    name: string;
    businessType: string;
    verificationStatus: string;
    photoKey: string | null;
  };
  location: {
    branchName: string;
    landmark: string | null;
    pincode: string | null;
  };
  village: {
    canonicalName: string;
    marathiName: string | null;
    hindiName: string | null;
  };
  category: {
    displayName: string;
    iconKey?: string;
  };
}

type ApplyView = 'DETAILS' | 'CONFIRM' | 'SUCCESS';

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { locale, t } = useI18n();
  const { token, user } = useAuth();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [consent, setConsent] = useState(true);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [view, setView] = useState<ApplyView>('DETAILS');
  const [busy, setBusy] = useState(false);

  const loadJob = useCallback(async () => {
    if (!params?.id) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<JobDetail>(`/jobs/${params.id}?locale=${locale}`, { locale });
      setJob(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t.errors.RESOURCE_NOT_FOUND);
    } finally {
      setLoading(false);
    }
  }, [params?.id, locale, t.errors.RESOURCE_NOT_FOUND, t.offline.offlineBanner]);

  useEffect(() => {
    void loadJob();
  }, [loadJob]);

  useEffect(() => {
    if (!token || !user || user.role !== UserRole.WORKER || !params?.id) return;
    apiFetch<Array<{ jobId: string; status: string }>>('/me/applications', { token, locale })
      .then((apps) => {
        const match = apps.find((a) => a.jobId === params.id && a.status !== 'WITHDRAWN');
        setAlreadyApplied(Boolean(match));
      })
      .catch(() => undefined);
    apiFetch<Array<{ id: string }>>(`/me/saved-jobs?locale=${locale}`, { token, locale })
      .then((list) => setSaved(list.some((j) => j.id === params.id)))
      .catch(() => undefined);
  }, [token, user, params?.id, locale]);

  const handleToggleSave = async () => {
    if (!job || !token || user?.role !== UserRole.WORKER) return;
    try {
      await apiFetch(`/me/saved-jobs/${job.id}`, {
        method: saved ? 'DELETE' : 'POST',
        token,
        locale,
      });
      setSaved((s) => !s);
    } catch {
      // ignore transient toggle error
    }
  };

  const handleSubmitApplication = async () => {
    if (!job) return;
    if (!token) {
      router.push('/login');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setApplyError(t.offline.offlineBanner);
      return;
    }
    setApplyError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ alreadyApplied: boolean }>(`/jobs/${job.id}/applications`, {
        method: 'POST',
        token,
        locale,
        headers: {
          'Idempotency-Key': `apply-${job.id}-${user?.id ?? 'worker'}`,
        },
        body: JSON.stringify({ workerContactConsent: consent }),
      });
      if (res.alreadyApplied) {
        setAlreadyApplied(true);
        setView('DETAILS');
      } else {
        setAlreadyApplied(true);
        setView('SUCCESS');
      }
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '760px' }}>
        <LoadingState />
      </div>
    );
  }

  if (loadError || !job) {
    return (
      <div
        className="ks-container"
        style={{ padding: '24px 16px', maxWidth: '760px', display: 'grid', gap: '12px' }}
      >
        <Link href="/jobs" className="ks-btn ks-btn-outline" style={{ width: 'fit-content' }}>
          ← {t.common.back}
        </Link>
        <ErrorState
          message={loadError ?? t.errors.RESOURCE_NOT_FOUND}
          onRetry={() => void loadJob()}
        />
      </div>
    );
  }

  // Screen 6: Green Apply Confirmation Success Screen (matching showcase.png bottom-right card)
  if (view === 'SUCCESS') {
    return (
      <div className="ks-container" style={{ padding: '32px 16px', maxWidth: '520px' }}>
        <div
          className="ks-card"
          style={{
            textAlign: 'center',
            display: 'grid',
            gap: '16px',
            padding: '36px 24px',
            borderTop: '6px solid var(--ks-success)',
          }}
        >
          <div
            style={{
              margin: '0 auto',
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              background: 'var(--ks-success-bg)',
              color: 'var(--ks-success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '36px',
              fontWeight: 800,
              border: '3px solid #86EFAC',
            }}
          >
            ✓
          </div>
          <h1 style={{ margin: 0, fontSize: '24px', color: 'var(--ks-navy)' }}>
            {t.applications.applySuccessTitle}
          </h1>
          <p style={{ margin: 0, color: 'var(--ks-text-muted)', lineHeight: 1.55 }}>
            {t.applications.applySuccessBody}
          </p>
          <div
            style={{
              background: 'var(--ks-bg)',
              padding: '12px',
              borderRadius: '12px',
              fontSize: '14px',
              fontWeight: 700,
              color: 'var(--ks-navy)',
            }}
          >
            {job.title} • {job.business.name}
          </div>
          <Link href="/applications" className="ks-btn ks-btn-primary" style={{ width: '100%' }}>
            {t.applications.doneOk}
          </Link>
          <Link href="/jobs" className="ks-btn ks-btn-outline" style={{ width: '100%' }}>
            {t.jobs.searchTitle}
          </Link>
        </div>
      </div>
    );
  }

  const villageName =
    locale === 'hi'
      ? (job.village.hindiName ?? job.village.canonicalName)
      : locale === 'mr'
        ? (job.village.marathiName ?? job.village.canonicalName)
        : job.village.canonicalName;

  const workModeLabel =
    job.workMode === WorkMode.REMOTE
      ? t.jobs.remote
      : job.workMode === WorkMode.HYBRID
        ? t.jobs.hybrid
        : t.jobs.onsite;

  // Screen 6 Confirmation View before submitting
  if (view === 'CONFIRM') {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '560px' }}>
        <div
          className="ks-card"
          style={{ display: 'grid', gap: '16px', borderTop: '5px solid var(--ks-yellow)' }}
        >
          <h1 style={{ margin: 0, fontSize: '22px', color: 'var(--ks-navy)' }}>
            {t.applications.confirmApplyTitle}
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--ks-text-muted)' }}>
            {t.applications.confirmApplyBody}
          </p>

          <div
            style={{
              background: 'var(--ks-bg)',
              padding: '14px',
              borderRadius: '12px',
              display: 'grid',
              gap: '6px',
            }}
          >
            <strong style={{ color: 'var(--ks-navy)', fontSize: '17px' }}>{job.title}</strong>
            <span style={{ fontSize: '14px', color: 'var(--ks-text-muted)' }}>
              {job.business.name} • {villageName}
            </span>
            <strong style={{ color: 'var(--ks-success)', fontSize: '18px' }}>
              ₹{job.rateAmount} / {job.paymentUnit}
            </strong>
          </div>

          <div
            style={{
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '13px',
              color: 'var(--ks-navy)',
              fontWeight: 600,
            }}
          >
            {t.applications.shareOnAcceptNotice}
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '14px',
              background: 'var(--ks-pale-yellow)',
              padding: '12px',
              borderRadius: '10px',
            }}
          >
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              style={{ marginTop: '3px', width: '18px', height: '18px' }}
            />
            <span>{t.applications.shareContactConsent}</span>
          </label>

          {applyError && <ErrorState message={applyError} />}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ks-btn ks-btn-outline"
              style={{ flex: '1 1 120px' }}
              disabled={busy}
              onClick={() => setView('DETAILS')}
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="ks-btn ks-btn-primary"
              style={{ flex: '2 1 200px' }}
              disabled={busy}
              onClick={() => void handleSubmitApplication()}
            >
              {busy ? t.common.loading : t.applications.confirmApplySubmit}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="ks-container"
      style={{ padding: '20px 16px 32px', maxWidth: '780px', display: 'grid', gap: '16px' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <Link href="/jobs" className="ks-btn ks-btn-outline" style={{ minHeight: '42px' }}>
          ← {t.common.back}
        </Link>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {user?.role === UserRole.WORKER && (
            <button
              type="button"
              onClick={() => void handleToggleSave()}
              className="ks-btn ks-btn-outline"
              style={{ minHeight: '42px' }}
            >
              {saved ? `★ ${t.dashboard.unsaveJobBtn}` : `☆ ${t.dashboard.saveJobBtn}`}
            </button>
          )}
          <Link
            href={`/reports?targetType=JOB&targetId=${job.id}`}
            className="ks-btn ks-btn-outline"
            style={{ minHeight: '42px', color: 'var(--ks-error)', borderColor: '#FECACA' }}
          >
            {t.jobs.reportJob}
          </Link>
        </div>
      </div>

      {/* Screen 5 Visual Hero Banner */}
      <div
        className="ks-card"
        style={{
          padding: 0,
          overflow: 'hidden',
          display: 'grid',
        }}
      >
        <div
          style={{
            background: 'linear-gradient(135deg, #17324D 0%, #23496D 100%)',
            padding: '24px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap',
            color: '#FFFFFF',
            borderBottom: '4px solid var(--ks-yellow)',
          }}
        >
          <CategoryVisual
            iconKey={job.category.iconKey ?? 'package'}
            size={84}
            variant="photo"
            alt={job.category.displayName}
          />
          <div style={{ flex: 1, minWidth: '200px', display: 'grid', gap: '6px' }}>
            <span
              className="ks-pill"
              style={{
                background: 'rgba(255,244,199,0.18)',
                color: 'var(--ks-pale-yellow)',
                width: 'fit-content',
              }}
            >
              {job.category.displayName}
            </span>
            <h1 style={{ margin: 0, fontSize: '24px', lineHeight: 1.25 }}>{job.title}</h1>
            <div style={{ fontSize: '14px', color: '#E2E8F0' }}>
              {villageName} • {workModeLabel}
            </div>
          </div>
        </div>

        <div style={{ padding: '20px', display: 'grid', gap: '18px' }}>
          {/* Rate & Slots Row */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: '#ECFDF5',
              padding: '14px 16px',
              borderRadius: '12px',
              border: '1px solid #BBF7D0',
            }}
          >
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--ks-success)' }}>
              ₹{job.rateAmount} / {job.paymentUnit}
            </div>
            <span className="ks-pill" style={{ background: '#FFFFFF', color: 'var(--ks-navy)' }}>
              {t.jobs.workersNeededShort}: {job.remainingSlots}/{job.workerCount}
            </span>
          </div>

          {/* Verified Business Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '12px 14px',
              background: 'var(--ks-bg)',
              borderRadius: '12px',
              flexWrap: 'wrap',
            }}
          >
            <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>
              {job.business.name}
            </strong>
            <span
              className="ks-pill"
              style={{
                background: '#DBEAFE',
                color: '#1D4ED8',
              }}
            >
              ✓ {t.business.verifiedBadge}
            </span>
          </div>

          {/* Description */}
          <div style={{ display: 'grid', gap: '6px' }}>
            <strong style={{ color: 'var(--ks-navy)', fontSize: '15px' }}>
              {t.jobs.jobDescriptionLabel}
            </strong>
            <p
              style={{
                margin: 0,
                lineHeight: 1.65,
                whiteSpace: 'pre-line',
                color: 'var(--ks-text)',
              }}
            >
              {job.description}
            </p>
          </div>

          {/* Schedule & Location Checklist */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            <div style={{ background: 'var(--ks-bg)', padding: '12px 14px', borderRadius: '12px' }}>
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)', fontWeight: 700 }}>
                {t.jobs.locationLabel}
              </div>
              <div style={{ fontWeight: 700, color: 'var(--ks-navy)', marginTop: '4px' }}>
                {villageName} — {job.location.branchName}
              </div>
              {job.location.landmark && (
                <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)', marginTop: '2px' }}>
                  {job.location.landmark}
                </div>
              )}
            </div>

            <div style={{ background: 'var(--ks-bg)', padding: '12px 14px', borderRadius: '12px' }}>
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)', fontWeight: 700 }}>
                {t.jobs.scheduleLabel}
              </div>
              <div style={{ fontWeight: 700, color: 'var(--ks-navy)', marginTop: '4px' }}>
                {job.shiftDetails ?? t.jobs.shiftDefault}
              </div>
              {job.deadlineAt && (
                <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)', marginTop: '2px' }}>
                  {t.jobs.deadlineOn}: {new Date(job.deadlineAt).toLocaleDateString('en-IN')}
                </div>
              )}
            </div>
          </div>

          {applyError && <ErrorState message={applyError} />}

          {/* Apply CTA / Already Applied */}
          {alreadyApplied ? (
            <div
              className="ks-badge-warn"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <strong style={{ color: 'var(--ks-navy)' }}>✓ {t.applications.alreadyApplied}</strong>
              <Link
                href="/applications"
                className="ks-btn ks-btn-navy"
                style={{ minHeight: '42px' }}
              >
                {t.applications.myApplicationsTitle}
              </Link>
            </div>
          ) : (
            <button
              type="button"
              className="ks-btn ks-btn-primary"
              style={{ width: '100%', minHeight: '52px', fontSize: '16px' }}
              disabled={job.remainingSlots === 0 || Boolean(user && user.role !== UserRole.WORKER)}
              onClick={() => {
                if (!token) {
                  router.push('/login');
                  return;
                }
                setApplyError(null);
                setView('CONFIRM');
              }}
            >
              {t.applications.applyButton}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
