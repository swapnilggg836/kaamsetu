'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ReportTargetType } from '@kaamsetu/shared';
import { useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

interface ReportItem {
  id: string;
  targetType: string;
  category: string;
  severity: string;
  status: string;
  createdAt: string;
}

const REPORT_BADGE: Record<string, { bg: string; color: string }> = {
  OPEN: { bg: 'var(--ks-pale-yellow)', color: '#92400E' },
  IN_REVIEW: { bg: '#DBEAFE', color: '#1D4ED8' },
  RESOLVED: { bg: 'var(--ks-success-bg)', color: 'var(--ks-success)' },
  DISMISSED: { bg: '#E2E8F0', color: '#475569' },
};

export function HelpSafetyView() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [targetType, setTargetType] = useState<ReportTargetType>(ReportTargetType.JOB);
  const [targetId, setTargetId] = useState('');
  const [category, setCategory] = useState('DELAYED_PAYMENT');
  const [description, setDescription] = useState('');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qsType = params.get('targetType');
      const qsId = params.get('targetId');
      if (qsType && Object.values(ReportTargetType).includes(qsType as ReportTargetType)) {
        setTargetType(qsType as ReportTargetType);
      }
      if (qsId) setTargetId(qsId);
    }
  }, []);

  useEffect(() => {
    if (user?.id && !targetId) {
      setTargetId(user.id);
    }
  }, [user?.id, targetId]);

  const loadReports = useCallback(async () => {
    if (!token || !user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadError(t.offline.offlineBanner);
      return;
    }
    setLoadingReports(true);
    setLoadError(null);
    try {
      const res = await apiFetch<ReportItem[]>('/me/reports', { token, locale });
      setReports(res);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoadingReports(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user) {
      void loadReports();
    }
  }, [authLoading, token, user, loadReports]);

  const submitReport = async () => {
    if (!token || !user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSubmitError(t.offline.offlineBanner);
      return;
    }
    setSubmitError(null);
    setSubmitSuccess(null);
    setBusy(true);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({
          targetType,
          targetId: targetId.trim() || user.id,
          category,
          severity: 'MEDIUM',
          description,
        }),
      });
      setDescription('');
      setSubmitSuccess(t.reports.reportSubmittedSuccess);
      await loadReports();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const reportStatusLabel = (status: string) => {
    const key = `status${status}` as keyof typeof t.reports;
    return t.reports[key] ?? status;
  };

  const faqs = [
    { q: t.reports.faq1Q, a: t.reports.faq1A },
    { q: t.reports.faq2Q, a: t.reports.faq2A },
    { q: t.reports.faq3Q, a: t.reports.faq3A },
  ];

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="22px" paddingBottom="22px">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <img
              src="/images/support-agent.jpg"
              alt={t.reports.title}
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--ks-yellow)',
                flexShrink: 0,
              }}
            />
            <h1 style={{ margin: 0, fontSize: '22px' }}>{t.reports.title}</h1>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link href="/safety" className="ks-btn ks-btn-outline" style={{ minHeight: '42px' }}>
              {t.footer.safety}
            </Link>
            <Link href="/privacy" className="ks-btn ks-btn-outline" style={{ minHeight: '42px' }}>
              {t.privacy.readPrivacyLink}
            </Link>
          </div>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '18px', maxWidth: '880px' }}>
        {/* Safety Guideline Box */}
        <div className="ks-badge-warn" style={{ display: 'grid', gap: '4px' }}>
          <strong>{t.reports.safetyRulesTitle}</strong>
          <span>{t.reports.safetyRulesBody}</span>
        </div>

        {/* Help Topics / FAQs */}
        <section style={{ display: 'grid', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
            {t.reports.helpTopicsTitle}
          </h2>
          <div style={{ display: 'grid', gap: '10px' }}>
            {faqs.map((faq) => (
              <div key={faq.q} className="ks-card" style={{ display: 'grid', gap: '6px' }}>
                <strong style={{ color: 'var(--ks-navy)' }}>{faq.q}</strong>
                <span style={{ fontSize: '14px', color: 'var(--ks-text-muted)', lineHeight: 1.5 }}>
                  {faq.a}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Report a Problem & Report Status */}
        {authLoading ? (
          <LoadingState />
        ) : !token || !user ? (
          <div className="ks-card" style={{ display: 'grid', gap: '12px', maxWidth: '520px' }}>
            <p style={{ margin: 0 }}>{t.errors.UNAUTHORIZED}</p>
            <Link href="/login" className="ks-btn ks-btn-primary">
              {t.nav.login}
            </Link>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '16px',
              alignItems: 'start',
            }}
          >
            <div id="report" className="ks-card" style={{ display: 'grid', gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
                {t.reports.submitReport}
              </h2>
              {submitSuccess && (
                <div
                  style={{
                    background: 'var(--ks-success-bg)',
                    color: 'var(--ks-success)',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '14px',
                  }}
                >
                  {submitSuccess}
                </div>
              )}
              {submitError && <ErrorState message={submitError} />}

              <select
                aria-label={t.reports.targetTypeLabel}
                className="ks-input"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as ReportTargetType)}
              >
                {Object.values(ReportTargetType).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>

              <input
                className="ks-input"
                placeholder={t.reports.targetIdOptionalHint}
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
              />

              <input
                className="ks-input"
                placeholder={t.reports.categoryLabel}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />

              <textarea
                className="ks-input"
                style={{ minHeight: '96px' }}
                placeholder={t.reports.descriptionLabel}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <button
                type="button"
                className="ks-btn ks-btn-primary"
                disabled={busy || description.trim().length < 5}
                onClick={() => void submitReport()}
              >
                {busy ? t.common.loading : t.reports.submitReport}
              </button>
            </div>

            <div id="report" className="ks-card" style={{ display: 'grid', gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
                {t.reports.myReports} ({reports.length})
              </h2>
              {loadingReports ? (
                <LoadingState />
              ) : loadError ? (
                <ErrorState message={loadError} onRetry={() => void loadReports()} />
              ) : reports.length === 0 ? (
                <EmptyState message={t.reports.noReportsYet} />
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {reports.map((r) => {
                    const badge = REPORT_BADGE[r.status] ?? {
                      bg: '#E2E8F0',
                      color: 'var(--ks-navy)',
                    };
                    return (
                      <div
                        key={r.id}
                        style={{
                          padding: '10px 12px',
                          border: '1px solid var(--ks-border)',
                          borderRadius: '10px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--ks-navy)', fontSize: '14px' }}>
                            {r.category}
                          </strong>
                          <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                            {r.targetType} • {new Date(r.createdAt).toLocaleDateString('en-IN')}
                          </div>
                        </div>
                        <span
                          className="ks-pill"
                          style={{ background: badge.bg, color: badge.color }}
                        >
                          {reportStatusLabel(r.status)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
