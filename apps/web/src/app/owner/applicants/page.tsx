'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { OwnerAuthGuard, useOwnerBusinesses } from '@/components/OwnerShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

type AppStatusFilter = 'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

interface ApplicantItem {
  id: string;
  jobId: string;
  status: string;
  pendingDurationHours: number;
  contactUnlocked: boolean;
  createdAt: string;
  job: { id: string; title: string; workerCount: number; acceptedCount: number };
  worker: {
    displayName: string;
    experienceLevel: string;
    availabilityStatus: string;
    village: { canonicalName: string; marathiName: string | null } | null;
  };
}

interface WorkerContactInfo {
  displayName: string;
  phone: string | null;
  telUri: string | null;
  whatsappUri: string | null;
  copyNumber: string | null;
}

const APP_BADGE: Record<string, { bg: string; color: string }> = {
  PENDING: { bg: 'var(--ks-pale-yellow)', color: '#92400E' },
  ACCEPTED: { bg: 'var(--ks-success-bg)', color: 'var(--ks-success)' },
  REJECTED: { bg: '#FEE2E2', color: 'var(--ks-error)' },
  WITHDRAWN: { bg: '#E2E8F0', color: '#475569' },
};

function OwnerApplicantsContent() {
  const { locale, t } = useI18n();
  const {
    token,
    activeBiz,
    selectedBizId,
    loading: bizLoading,
    error: bizError,
    reloadBusinesses,
  } = useOwnerBusinesses();

  const [items, setItems] = useState<ApplicantItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<AppStatusFilter>('ALL');
  const [filterJobId, setFilterJobId] = useState('');
  const [contacts, setContacts] = useState<Record<string, WorkerContactInfo>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const jId = qs.get('jobId');
      if (jId) setFilterJobId(jId);
    }
  }, []);

  const loadApplicants = useCallback(async () => {
    if (!token || !selectedBizId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterJobId) params.set('jobId', filterJobId);
      const res = await apiFetch<{ items: ApplicantItem[] }>(
        `/businesses/${selectedBizId}/applications?${params.toString()}`,
        { token, locale },
      );
      setItems(Array.isArray(res.items) ? res.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, selectedBizId, filterJobId, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!bizLoading && selectedBizId) {
      void loadApplicants();
    } else if (!bizLoading) {
      setLoading(false);
    }
  }, [bizLoading, selectedBizId, loadApplicants]);

  const statusLabel = (s: string) => {
    const key = `status${s}` as keyof typeof t.applications;
    return t.applications[key] ?? s;
  };

  const handleDecision = async (
    appId: string,
    decision: 'ACCEPT' | 'REJECT' | 'CANCEL_ACCEPTANCE',
  ) => {
    if (!token) return;
    if (decision === 'REJECT' && !window.confirm(t.applications.confirmRejectPrompt)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionMsg(t.offline.offlineBanner);
      return;
    }
    setBusyId(appId);
    setActionMsg(null);
    try {
      await apiFetch(`/applications/${appId}/decision`, {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({
          decision,
          ownerContactConsent: decision === 'ACCEPT',
        }),
      });
      await loadApplicants();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : t.errors.CAPACITY_EXCEEDED);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevealContact = async (appId: string) => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionMsg(t.offline.offlineBanner);
      return;
    }
    setActionMsg(null);
    try {
      const c = await apiFetch<WorkerContactInfo>(`/applications/${appId}/contact`, {
        token,
        locale,
      });
      setContacts((prev) => ({ ...prev, [appId]: c }));
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : t.contact.consentPending);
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

  const tabs: Array<{ key: AppStatusFilter; label: string; count: number }> = [
    { key: 'ALL', label: t.jobs.filterAll, count: items.length },
    {
      key: 'PENDING',
      label: statusLabel('PENDING'),
      count: items.filter((i) => i.status === 'PENDING').length,
    },
    {
      key: 'ACCEPTED',
      label: statusLabel('ACCEPTED'),
      count: items.filter((i) => i.status === 'ACCEPTED').length,
    },
    {
      key: 'REJECTED',
      label: statusLabel('REJECTED'),
      count: items.filter((i) => i.status === 'REJECTED').length,
    },
    {
      key: 'WITHDRAWN',
      label: statusLabel('WITHDRAWN'),
      count: items.filter((i) => i.status === 'WITHDRAWN').length,
    },
  ];

  const filtered = filterStatus === 'ALL' ? items : items.filter((i) => i.status === filterStatus);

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
              {t.applications.applicantsTitle} ({items.length})
            </h1>
            {filterJobId && (
              <button
                type="button"
                onClick={() => setFilterJobId('')}
                className="ks-btn ks-btn-outline"
                style={{ minHeight: '40px' }}
              >
                {t.jobs.filterAll}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {tabs.map((tb) => (
              <button
                key={tb.key}
                type="button"
                onClick={() => setFilterStatus(tb.key)}
                className="ks-btn"
                style={{
                  minHeight: '40px',
                  padding: '6px 14px',
                  fontSize: '13px',
                  whiteSpace: 'nowrap',
                  background: filterStatus === tb.key ? 'var(--ks-yellow)' : '#23496D',
                  color: filterStatus === tb.key ? 'var(--ks-navy)' : '#FFFFFF',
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
          <ErrorState message={error} onRetry={() => void loadApplicants()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={t.applications.noApplications}
            ctaLabel={t.nav.myJobs}
            ctaHref="/owner/jobs"
          />
        ) : (
          filtered.map((app) => {
            const badge = APP_BADGE[app.status] ?? { bg: '#E2E8F0', color: 'var(--ks-navy)' };
            const contact = contacts[app.id];
            const busy = busyId === app.id;
            const slotFull = app.job.acceptedCount >= app.job.workerCount;

            return (
              <article key={app.id} className="ks-card" style={{ display: 'grid', gap: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '17px', color: 'var(--ks-navy)' }}>
                      {app.worker.displayName}
                    </strong>
                    <div
                      style={{ fontSize: '13px', color: 'var(--ks-text-muted)', marginTop: '3px' }}
                    >
                      {app.job.title} • {t.dashboard.filledSlots}: {app.job.acceptedCount}/
                      {app.job.workerCount}
                    </div>
                    <div
                      style={{ fontSize: '13px', color: 'var(--ks-text-muted)', marginTop: '2px' }}
                    >
                      {app.worker.village?.marathiName ?? app.worker.village?.canonicalName ?? ''} •{' '}
                      {app.worker.experienceLevel === 'EXPERIENCED'
                        ? t.worker.experienced
                        : t.worker.fresher}{' '}
                      •{' '}
                      {app.worker.availabilityStatus === 'AVAILABLE'
                        ? t.worker.available
                        : app.worker.availabilityStatus === 'BUSY'
                          ? t.worker.busy
                          : t.worker.inactive}
                      {app.pendingDurationHours > 0
                        ? ` • ${t.applications.pendingDurationHours}: ${app.pendingDurationHours}`
                        : ''}
                    </div>
                  </div>
                  <span className="ks-pill" style={{ background: badge.bg, color: badge.color }}>
                    {statusLabel(app.status)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {app.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        disabled={busy || slotFull}
                        onClick={() => void handleDecision(app.id, 'ACCEPT')}
                        className="ks-btn ks-btn-primary"
                      >
                        {t.applications.acceptButton}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecision(app.id, 'REJECT')}
                        className="ks-btn ks-btn-outline"
                      >
                        {t.applications.rejectButton}
                      </button>
                    </>
                  )}

                  {app.status === 'ACCEPTED' && (
                    <>
                      {!contact && (
                        <button
                          type="button"
                          onClick={() => void handleRevealContact(app.id)}
                          className="ks-btn ks-btn-primary"
                        >
                          {t.contact.approvedContactTitle}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecision(app.id, 'CANCEL_ACCEPTANCE')}
                        className="ks-btn ks-btn-outline"
                      >
                        {t.applications.cancelAcceptanceButton}
                      </button>
                    </>
                  )}
                </div>

                {app.status === 'ACCEPTED' && contact && (
                  <div
                    style={{
                      background: 'var(--ks-pale-yellow)',
                      padding: '12px',
                      borderRadius: '12px',
                      display: 'grid',
                      gap: '10px',
                    }}
                  >
                    <strong style={{ color: 'var(--ks-navy)' }}>
                      {t.contact.approvedContactTitle}: {contact.displayName}
                    </strong>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {contact.telUri && (
                        <a href={contact.telUri} className="ks-btn ks-btn-navy">
                          {t.contact.callOption}: {contact.phone}
                        </a>
                      )}
                      {contact.whatsappUri && (
                        <a
                          href={contact.whatsappUri}
                          target="_blank"
                          rel="noreferrer"
                          className="ks-btn ks-btn-primary"
                        >
                          {t.contact.whatsappOption}
                        </a>
                      )}
                      {contact.copyNumber && (
                        <button
                          type="button"
                          className="ks-btn ks-btn-outline"
                          onClick={() => {
                            void navigator.clipboard?.writeText(contact.copyNumber!);
                            setActionMsg(t.contact.copied);
                          }}
                        >
                          {t.contact.copyNumber}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {slotFull && app.status === 'PENDING' && (
                  <div style={{ fontSize: '12.5px', color: 'var(--ks-error)', fontWeight: 600 }}>
                    {t.errors.CAPACITY_EXCEEDED}
                  </div>
                )}
              </article>
            );
          })
        )}

        <div style={{ marginTop: '6px' }}>
          <Link href="/owner" className="ks-btn ks-btn-outline">
            ← {t.nav.ownerDashboard}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function OwnerApplicantsPage() {
  return (
    <OwnerAuthGuard>
      <OwnerApplicantsContent />
    </OwnerAuthGuard>
  );
}
