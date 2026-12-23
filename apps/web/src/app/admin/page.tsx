'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ADMIN_ROLES } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

type AdminTab = 'CATEGORIES' | 'VERIFICATION' | 'REPORTS' | 'ASSISTED' | 'SERVICE_AREA' | 'AUDIT';

interface VerificationQueueItem {
  id: string;
  name: string;
  businessType: string;
  verificationStatus: string;
  riskFlags: string[];
}

interface AdminReportItem {
  id: string;
  targetType: string;
  category: string;
  severity: string;
  status: string;
  description: string;
}

interface AnalyticsOverview {
  totalUsers: number;
  verifiedBusinesses: number;
  pendingVerifications: number;
  activeJobs: number;
  openReports: number;
}

export default function AdminPage() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<AdminTab>('VERIFICATION');
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; action: string; entityType: string; createdAt: string }>
  >([]);
  const [queue, setQueue] = useState<VerificationQueueItem[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);

  const [assistedMobile, setAssistedMobile] = useState('');
  const [assistedName, setAssistedName] = useState('');
  const [assistedVillageId, setAssistedVillageId] = useState('');

  // Add category form
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatEn, setNewCatEn] = useState('');
  const [newCatMr, setNewCatMr] = useState('');

  // MFA enrollment + verification
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSetupSecret, setMfaSetupSecret] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCategories = () => {
    apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale })
      .then(setCategories)
      .catch(() => setCategories([]));
  };

  useEffect(() => {
    loadCategories();
    apiFetch<ApiVillageItem[]>('/service-area/villages', { locale })
      .then((vs) => {
        setVillages(vs);
        if (vs[0]) setAssistedVillageId((prev) => prev || vs[0].id);
      })
      .catch(() => setVillages([]));
  }, [locale]);

  const loadVerificationQueue = async () => {
    if (!token) return;
    try {
      const [qRes, ov] = await Promise.all([
        apiFetch<{ items: VerificationQueueItem[] }>('/admin/businesses/verification-queue', {
          token,
          locale,
        }),
        apiFetch<AnalyticsOverview>('/admin/analytics/overview', { token, locale }),
      ]);
      setQueue(qRes.items);
      setAnalytics(ov);
      setStatusMsg(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.FORBIDDEN);
    }
  };

  const loadReports = async () => {
    if (!token) return;
    try {
      const [rep, ov] = await Promise.all([
        apiFetch<{ items: AdminReportItem[] }>('/admin/reports', { token, locale }),
        apiFetch<AnalyticsOverview>('/admin/analytics/overview', { token, locale }),
      ]);
      setReports(rep.items);
      setAnalytics(ov);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.FORBIDDEN);
    }
  };

  const loadAuditLogs = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{
        items: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
      }>('/admin/audit-logs', { token, locale });
      setAuditLogs(res.items);
      setStatusMsg(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.FORBIDDEN);
    }
  };

  useEffect(() => {
    if (token && user && (ADMIN_ROLES as readonly string[]).includes(user.role)) {
      void loadVerificationQueue();
    }
  }, [token, user]);

  if (authLoading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <p>{t.common.loading}</p>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px', maxWidth: '480px' }}>
          <p style={{ margin: 0 }}>{t.errors.UNAUTHORIZED}</p>
          <Link href="/admin/login" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  if (!(ADMIN_ROLES as readonly string[]).includes(user.role)) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px', maxWidth: '520px' }}>
          <p style={{ margin: 0 }}>{t.errors.FORBIDDEN}</p>
          <Link href={getDashboardPathForRole(user.role)} className="ks-btn ks-btn-primary">
            {t.dashboard.goToMyDashboard}
          </Link>
        </div>
      </div>
    );
  }

  const handleSetupMfa = async () => {
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ secret: string; otpauthUrl: string }>('/auth/mfa/setup', {
        method: 'POST',
        token,
        locale,
      });
      setMfaSetupSecret(res.secret);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.FORBIDDEN);
    }
  };

  const handleVerifyMfa = async () => {
    setStatusMsg(null);
    try {
      await apiFetch('/auth/mfa/verify', {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({ code: mfaCode }),
      });
      setStatusMsg(t.auth.sessionSaved);
      setMfaSetupSecret(null);
      await loadVerificationQueue();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.MFA_INVALID);
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 72px)', flexWrap: 'wrap' }}>
      <aside
        style={{
          width: '260px',
          background: 'var(--ks-navy)',
          color: '#FFFFFF',
          padding: '24px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: '18px', marginBottom: '12px' }}>
          {t.admin.dashboardTitle}
        </div>
        <button
          type="button"
          className={`ks-btn ${tab === 'VERIFICATION' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => {
            setTab('VERIFICATION');
            void loadVerificationQueue();
          }}
        >
          {t.admin.verificationQueueTitle}
        </button>
        <button
          type="button"
          className={`ks-btn ${tab === 'CATEGORIES' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => setTab('CATEGORIES')}
        >
          {t.nav.categories}
        </button>
        <button
          type="button"
          className={`ks-btn ${tab === 'REPORTS' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => {
            setTab('REPORTS');
            void loadReports();
          }}
        >
          {t.reports.moderationQueue}
        </button>
        <button
          type="button"
          className={`ks-btn ${tab === 'ASSISTED' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => setTab('ASSISTED')}
        >
          {t.reports.assistedRegTitle}
        </button>
        <button
          type="button"
          className={`ks-btn ${tab === 'SERVICE_AREA' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => setTab('SERVICE_AREA')}
        >
          {t.nav.serviceArea}
        </button>
        <button
          type="button"
          className={`ks-btn ${tab === 'AUDIT' ? 'ks-btn-primary' : 'ks-btn-navy'}`}
          style={{ justifyContent: 'flex-start' }}
          onClick={() => {
            setTab('AUDIT');
            void loadAuditLogs();
          }}
        >
          {t.nav.auditLogs}
        </button>
      </aside>

      <section
        style={{
          flex: 1,
          padding: '24px',
          minWidth: '280px',
          display: 'grid',
          gap: '16px',
          alignContent: 'start',
        }}
      >
        <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ color: 'var(--ks-navy)' }}>{t.auth.mfaTitle}:</strong>
            <input
              type="text"
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="000000"
              className="ks-input"
              style={{ width: '160px' }}
            />
            <button type="button" className="ks-btn ks-btn-primary" onClick={handleVerifyMfa}>
              {t.auth.mfaVerify}
            </button>
            {!user.mfaEnabled && (
              <button type="button" className="ks-btn ks-btn-outline" onClick={handleSetupMfa}>
                {t.dashboard.mfaSetupBtn}
              </button>
            )}
            {statusMsg && (
              <span style={{ fontSize: '14px', color: 'var(--ks-navy)' }}>{statusMsg}</span>
            )}
          </div>
          {mfaSetupSecret && (
            <div className="ks-badge-warn">
              {t.dashboard.mfaSecretNotice} <strong>{mfaSetupSecret}</strong>
            </div>
          )}
        </div>

        {analytics && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '12px',
            }}
          >
            <div className="ks-card">
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>Users</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                {analytics.totalUsers}
              </div>
            </div>
            <div className="ks-card">
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                Verified Businesses
              </div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                {analytics.verifiedBusinesses}
              </div>
            </div>
            <div className="ks-card">
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>Active Jobs</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                {analytics.activeJobs}
              </div>
            </div>
            <div className="ks-card">
              <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                Pending Verifications
              </div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--ks-navy)' }}>
                {analytics.pendingVerifications}
              </div>
            </div>
          </div>
        )}

        {tab === 'CATEGORIES' && (
          <div className="ks-card" style={{ display: 'grid', gap: '16px' }}>
            <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.admin.categoriesTitle}</h2>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                className="ks-input"
                style={{ maxWidth: '180px' }}
                placeholder="slug (e.g. tailoring)"
                value={newCatSlug}
                onChange={(e) => setNewCatSlug(e.target.value)}
              />
              <input
                className="ks-input"
                style={{ maxWidth: '200px' }}
                placeholder="English Name"
                value={newCatEn}
                onChange={(e) => setNewCatEn(e.target.value)}
              />
              <input
                className="ks-input"
                style={{ maxWidth: '200px' }}
                placeholder="मराठी नाव"
                value={newCatMr}
                onChange={(e) => setNewCatMr(e.target.value)}
              />
              <button
                type="button"
                className="ks-btn ks-btn-primary"
                onClick={async () => {
                  try {
                    await apiFetch('/admin/categories', {
                      method: 'POST',
                      token,
                      locale,
                      body: JSON.stringify({
                        slug: newCatSlug,
                        canonicalName: newCatEn,
                        translations: [
                          { locale: 'en', displayName: newCatEn, needsNativeReview: false },
                          {
                            locale: 'mr',
                            displayName: newCatMr || newCatEn,
                            needsNativeReview: true,
                          },
                        ],
                      }),
                    });
                    setNewCatSlug('');
                    setNewCatEn('');
                    setNewCatMr('');
                    loadCategories();
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : t.errors.FORBIDDEN);
                  }
                }}
              >
                {t.admin.createCategory}
              </button>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  style={{
                    padding: '12px',
                    border: '1px solid var(--ks-border)',
                    borderRadius: '10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <strong>{cat.displayName}</strong>
                    <button
                      type="button"
                      className="ks-btn ks-btn-outline"
                      onClick={async () => {
                        await apiFetch(`/admin/categories/${cat.id}`, {
                          method: 'PATCH',
                          token,
                          locale,
                          body: JSON.stringify({ isActive: !cat.isActive }),
                        });
                        loadCategories();
                      }}
                    >
                      {cat.isActive ? t.admin.retireCategory : t.admin.activateCategory}
                    </button>
                  </div>
                  {cat.needsNativeReview && (
                    <div style={{ fontSize: '12px', color: '#B45309' }}>
                      {t.admin.needsNativeReview}
                    </div>
                  )}
                  <div style={{ marginTop: '6px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {cat.children.map((sub) => (
                      <span
                        key={sub.id}
                        style={{
                          background: 'var(--ks-bg)',
                          padding: '4px 10px',
                          borderRadius: '999px',
                          fontSize: '13px',
                        }}
                      >
                        {sub.displayName}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'VERIFICATION' && (
          <div className="ks-card">
            <h2 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>
              {t.admin.verificationQueueTitle}
            </h2>
            <div style={{ display: 'grid', gap: '10px' }}>
              {queue.map((b) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px',
                    border: '1px solid var(--ks-border)',
                    borderRadius: '10px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <div>
                    <strong>{b.name}</strong> ({b.businessType}) • {b.verificationStatus}
                    {b.riskFlags.length > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--ks-error)' }}>
                        {b.riskFlags.join(', ')}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="ks-btn ks-btn-primary"
                      onClick={async () => {
                        await apiFetch(`/admin/businesses/${b.id}/decision`, {
                          method: 'POST',
                          token,
                          locale,
                          body: JSON.stringify({
                            action: 'VERIFY',
                            reason: 'Verified via admin console',
                          }),
                        });
                        void loadVerificationQueue();
                      }}
                    >
                      {t.admin.verifyAction}
                    </button>
                    <button
                      type="button"
                      className="ks-btn ks-btn-outline"
                      onClick={async () => {
                        await apiFetch(`/admin/businesses/${b.id}/decision`, {
                          method: 'POST',
                          token,
                          locale,
                          body: JSON.stringify({
                            action: 'REJECT',
                            reason: 'Incomplete address/details',
                          }),
                        });
                        void loadVerificationQueue();
                      }}
                    >
                      {t.admin.rejectAction}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'REPORTS' && (
          <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
            <h2 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.reports.moderationQueue}</h2>
            {reports.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: '12px',
                  border: '1px solid var(--ks-border)',
                  borderRadius: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  <strong>{r.category}</strong> [{r.severity}] ({r.status}) — {r.description}
                </div>
                <button
                  type="button"
                  className="ks-btn ks-btn-primary"
                  onClick={async () => {
                    await apiFetch(`/admin/reports/${r.id}`, {
                      method: 'PATCH',
                      token,
                      locale,
                      body: JSON.stringify({
                        status: 'RESOLVED',
                        resolutionNote: 'Resolved by admin',
                      }),
                    });
                    void loadReports();
                  }}
                >
                  Resolve
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'ASSISTED' && (
          <div className="ks-card" style={{ display: 'grid', gap: '10px', maxWidth: '480px' }}>
            <h2 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.reports.assistedRegTitle}</h2>
            <input
              className="ks-input"
              placeholder={t.auth.mobilePlaceholder}
              value={assistedMobile}
              onChange={(e) => setAssistedMobile(e.target.value)}
            />
            <input
              className="ks-input"
              placeholder={t.worker.displayName}
              value={assistedName}
              onChange={(e) => setAssistedName(e.target.value)}
            />
            <select
              className="ks-input"
              value={assistedVillageId}
              onChange={(e) => setAssistedVillageId(e.target.value)}
            >
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.marathiName ?? v.canonicalName}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ks-btn ks-btn-primary"
              onClick={async () => {
                try {
                  await apiFetch('/admin/workers/assisted-registration', {
                    method: 'POST',
                    token,
                    locale,
                    body: JSON.stringify({
                      mobile: assistedMobile,
                      displayName: assistedName,
                      villageId: assistedVillageId,
                      preferredLanguage: locale,
                    }),
                  });
                  setStatusMsg(t.worker.profileSaved);
                  setAssistedMobile('');
                  setAssistedName('');
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
                }
              }}
            >
              {t.common.save}
            </button>
          </div>
        )}

        {tab === 'SERVICE_AREA' && (
          <div className="ks-card">
            <h2 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.admin.serviceAreaTitle}</h2>
            <div style={{ display: 'grid', gap: '8px' }}>
              {villages.map((v) => (
                <div
                  key={v.id}
                  style={{
                    padding: '10px',
                    border: '1px solid var(--ks-border)',
                    borderRadius: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <span>
                    {v.marathiName ?? v.canonicalName} ({v.canonicalName})
                  </span>
                  {v.isPlaceholder && (
                    <span className="ks-badge-warn" style={{ padding: '2px 8px' }}>
                      PLACEHOLDER
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'AUDIT' && (
          <div className="ks-card">
            <h2 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.admin.auditLogsTitle}</h2>
            <div style={{ display: 'grid', gap: '8px' }}>
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    padding: '10px',
                    border: '1px solid var(--ks-border)',
                    borderRadius: '8px',
                    fontSize: '14px',
                  }}
                >
                  <strong>{log.action}</strong> — {log.entityType} ({log.createdAt})
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
