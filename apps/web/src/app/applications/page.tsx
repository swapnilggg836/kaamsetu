'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { CategoryVisual } from '@/components/CategoryVisual';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

type AppFilter = 'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

interface MyAppItem {
  id: string;
  jobId: string;
  status: string;
  decisionNotePublic: string | null;
  contactUnlocked: boolean;
  createdAt: string;
  job: {
    id: string;
    title: string;
    rateAmount: number;
    paymentUnit: string;
    business: { id: string; name: string };
    village: { canonicalName: string; marathiName: string | null };
    category?: { iconKey: string | null } | null;
  };
}

interface ApprovedContact {
  displayName: string;
  phone: string | null;
  telUri: string | null;
  whatsappUri: string | null;
  copyNumber: string | null;
}

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  PENDING: { bg: 'var(--ks-pale-yellow)', color: '#92400E' },
  ACCEPTED: { bg: 'var(--ks-success-bg)', color: 'var(--ks-success)' },
  REJECTED: { bg: '#FEE2E2', color: 'var(--ks-error)' },
  WITHDRAWN: { bg: '#E2E8F0', color: '#475569' },
};

export default function MyApplicationsPage() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<MyAppItem[]>([]);
  const [filter, setFilter] = useState<AppFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Record<string, ApprovedContact>>({});

  const loadApps = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.WORKER) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MyAppItem[]>('/me/applications', { token, locale });
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.WORKER) {
      void loadApps();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadApps]);

  const statusLabel = (status: string) => {
    const key = `status${status}` as keyof typeof t.applications;
    return t.applications[key] ?? status;
  };

  const revealContact = async (applicationId: string) => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionMsg(t.offline.offlineBanner);
      return;
    }
    setActionMsg(null);
    try {
      const res = await apiFetch<ApprovedContact>(`/applications/${applicationId}/contact`, {
        token,
        locale,
      });
      setContacts((prev) => ({ ...prev, [applicationId]: res }));
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : t.contact.consentPending);
    }
  };

  const withdraw = async (applicationId: string) => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionMsg(t.offline.offlineBanner);
      return;
    }
    setWithdrawingId(applicationId);
    setActionMsg(null);
    try {
      await apiFetch(`/applications/${applicationId}/withdraw`, {
        method: 'POST',
        token,
        locale,
      });
      setConfirmWithdrawId(null);
      await loadApps();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setWithdrawingId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '820px' }}>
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

  const tabs: Array<{ key: AppFilter; label: string; count: number }> = [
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

  const filtered = filter === 'ALL' ? items : items.filter((i) => i.status === filter);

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
            <h1 style={{ margin: 0, fontSize: '22px' }}>{t.applications.myApplicationsTitle}</h1>
            <Link href="/worker" className="ks-btn ks-btn-outline" style={{ minHeight: '40px' }}>
              ← {t.common.back}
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

      <div className="ks-container" style={{ display: 'grid', gap: '14px', maxWidth: '880px' }}>
        {actionMsg && <div className="ks-badge-warn">{actionMsg}</div>}
        {error ? (
          <ErrorState message={error} onRetry={() => void loadApps()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={t.applications.noApplications}
            ctaLabel={t.jobs.searchTitle}
            ctaHref="/jobs"
          />
        ) : (
          filtered.map((item) => {
            const contact = contacts[item.id];
            const badgeStyle = STATUS_STYLE[item.status] ?? {
              bg: '#E2E8F0',
              color: 'var(--ks-navy)',
            };
            const isAccepted = item.status === 'ACCEPTED' && item.contactUnlocked;
            const canWithdraw = item.status === 'PENDING' || item.status === 'ACCEPTED';

            return (
              <article key={item.id} className="ks-card" style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <CategoryVisual
                    iconKey={item.job.category?.iconKey ?? 'package'}
                    size={58}
                    variant="photo"
                    alt={item.job.title}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '8px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <Link
                        href={`/jobs/${item.jobId}`}
                        style={{ fontWeight: 800, fontSize: '17px', color: 'var(--ks-navy)' }}
                      >
                        {item.job.title}
                      </Link>
                      <span
                        className="ks-pill"
                        style={{ background: badgeStyle.bg, color: badgeStyle.color }}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    <div
                      style={{ fontSize: '13px', color: 'var(--ks-text-muted)', marginTop: '4px' }}
                    >
                      {item.job.business.name} •{' '}
                      {item.job.village.marathiName ?? item.job.village.canonicalName}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: '12px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        marginTop: '6px',
                      }}
                    >
                      <strong style={{ color: 'var(--ks-success)', fontSize: '15px' }}>
                        ₹{item.job.rateAmount} / {item.job.paymentUnit}
                      </strong>
                      <span style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                        {new Date(item.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {item.status === 'REJECTED' && (
                  <div
                    style={{
                      fontSize: '13px',
                      color: 'var(--ks-text-muted)',
                      background: 'var(--ks-bg)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                    }}
                  >
                    {item.decisionNotePublic ?? t.applications.neutralRejectedNote}
                  </div>
                )}

                {confirmWithdrawId === item.id ? (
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
                    <strong style={{ color: 'var(--ks-error)' }}>
                      {t.applications.withdrawConfirmTitle}
                    </strong>
                    <span style={{ fontSize: '13px', color: 'var(--ks-text)' }}>
                      {t.applications.withdrawConfirmBody}
                    </span>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="ks-btn ks-btn-outline"
                        disabled={withdrawingId === item.id}
                        onClick={() => setConfirmWithdrawId(null)}
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        className="ks-btn"
                        style={{ background: 'var(--ks-error)', color: '#FFFFFF' }}
                        disabled={withdrawingId === item.id}
                        onClick={() => void withdraw(item.id)}
                      >
                        {withdrawingId === item.id
                          ? t.common.loading
                          : t.applications.withdrawConfirmYes}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {isAccepted && !contact && (
                      <button
                        type="button"
                        className="ks-btn ks-btn-primary"
                        onClick={() => void revealContact(item.id)}
                      >
                        {t.contact.approvedContactTitle}
                      </button>
                    )}

                    {canWithdraw && (
                      <button
                        type="button"
                        className="ks-btn ks-btn-outline"
                        onClick={() => setConfirmWithdrawId(item.id)}
                      >
                        {t.applications.withdrawButton}
                      </button>
                    )}

                    <Link
                      href={`/help?targetType=BUSINESS&targetId=${item.job.business.id}#report`}
                      className="ks-btn ks-btn-outline"
                      style={{ color: 'var(--ks-error)', borderColor: '#FECACA' }}
                    >
                      {t.reports.submitReport}
                    </Link>
                  </div>
                )}

                {isAccepted && contact && (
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
                    <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                      {t.contact.noWhatsappFallback}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
