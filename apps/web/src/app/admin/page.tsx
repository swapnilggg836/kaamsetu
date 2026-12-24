'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ADMIN_ROLES, BusinessVerificationStatus } from '@kaamsetu/shared';
import { Admin30DayChart, DailyActivityPoint } from '@/components/AdminChart';
import {
  AdminAuditLogsSection,
  AdminAuditRow,
  AdminBusinessRow,
  AdminCategoriesSection,
  AdminComplaintsSection,
  AdminJobRow,
  AdminJobsSection,
  AdminReportRow,
  AdminShopsSection,
  AdminUserRow,
  AdminUsersSection,
  AdminVerificationSection,
  AdminVillagesSection,
} from '@/components/AdminOperationsSections';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { ADMIN_TAB_EVENT, AdminTabKey, dispatchAdminTab, parseAdminTab } from '@/lib/admin-nav';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

type AdminTab = AdminTabKey;

interface AnalyticsOverview {
  totalUsers: number;
  totalWorkers: number;
  totalOwners: number;
  verifiedBusinesses: number;
  pendingVerifications: number;
  activeJobs: number;
  totalApplications: number;
  openReports: number;
}

interface AnalyticsCharts {
  dailyActivity: DailyActivityPoint[];
  categoryBreakdown: Array<{
    categoryId: string;
    slug: string;
    translations: Array<{ locale: string; displayName: string }>;
    activeJobs: number;
  }>;
}

export default function AdminPage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading, refreshAuth, logout } = useAuth();

  const [tab, setTab] = useState<AdminTab>('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [charts, setCharts] = useState<AnalyticsCharts | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [shops, setShops] = useState<AdminBusinessRow[]>([]);
  const [shopStatusFilter, setShopStatusFilter] = useState('');
  const [queue, setQueue] = useState<AdminBusinessRow[]>([]);
  const [queueStatus, setQueueStatus] = useState<BusinessVerificationStatus>(
    BusinessVerificationStatus.PENDING,
  );
  const [jobs, setJobs] = useState<AdminJobRow[]>([]);
  const [jobStatusFilter, setJobStatusFilter] = useState('');
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<Array<ApiVillageItem & { isActive?: boolean }>>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditRow[]>([]);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');

  // Inline MFA fallback if admin session lacks MFA yet
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSetupSecret, setMfaSetupSecret] = useState<string | null>(null);

  const isAdminUser = Boolean(user && (ADMIN_ROLES as readonly string[]).includes(user.role));

  const loadTab = useCallback(
    async (targetTab: AdminTab) => {
      if (!token || !isAdminUser) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setError(t.offline.offlineBanner);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        if (targetTab === 'OVERVIEW') {
          const [ov, ch] = await Promise.all([
            apiFetch<AnalyticsOverview>('/admin/analytics/overview', { token, locale }),
            apiFetch<AnalyticsCharts>('/admin/analytics/charts', { token, locale }),
          ]);
          setAnalytics(ov);
          setCharts(ch);
        } else if (targetTab === 'USERS') {
          const qs = userRoleFilter ? `?role=${userRoleFilter}` : '';
          const res = await apiFetch<{ items: AdminUserRow[] }>(`/admin/users${qs}`, {
            token,
            locale,
          });
          setUsers(res.items);
        } else if (targetTab === 'SHOPS') {
          const qs = shopStatusFilter ? `?status=${shopStatusFilter}` : '';
          const res = await apiFetch<{ items: AdminBusinessRow[] }>(`/admin/businesses${qs}`, {
            token,
            locale,
          });
          setShops(res.items);
        } else if (targetTab === 'VERIFICATION') {
          const res = await apiFetch<{ items: AdminBusinessRow[] }>(
            `/admin/businesses/verification-queue?status=${queueStatus}`,
            { token, locale },
          );
          setQueue(res.items);
        } else if (targetTab === 'JOBS') {
          const qs = jobStatusFilter ? `?status=${jobStatusFilter}` : '';
          const res = await apiFetch<{ items: AdminJobRow[] }>(`/admin/jobs${qs}`, {
            token,
            locale,
          });
          setJobs(res.items);
        } else if (targetTab === 'CATEGORIES') {
          const cats = await apiFetch<ApiCategoryItem[]>(
            `/admin/categories?locale=${locale}&includeRetired=true`,
            { token, locale },
          );
          setCategories(cats);
        } else if (targetTab === 'VILLAGES') {
          const vs = await apiFetch<Array<ApiVillageItem & { isActive?: boolean }>>(
            '/admin/villages',
            { token, locale },
          );
          setVillages(vs);
        } else if (targetTab === 'COMPLAINTS') {
          const rep = await apiFetch<{ items: AdminReportRow[] }>('/admin/reports', {
            token,
            locale,
          });
          setReports(rep.items);
        } else if (targetTab === 'AUDIT') {
          const qs = auditEntityFilter ? `?entityType=${auditEntityFilter}` : '';
          const res = await apiFetch<{ items: AdminAuditRow[] }>(`/admin/audit-logs${qs}`, {
            token,
            locale,
          });
          setAuditLogs(res.items);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t.errors.FORBIDDEN);
      } finally {
        setLoading(false);
      }
    },
    [
      token,
      isAdminUser,
      locale,
      userRoleFilter,
      shopStatusFilter,
      queueStatus,
      jobStatusFilter,
      auditEntityFilter,
      t.errors.FORBIDDEN,
      t.offline.offlineBanner,
    ],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const paramTab = new URLSearchParams(window.location.search).get('tab');
      setTab(parseAdminTab(paramTab));
    };
    const onTabEvent = (ev: Event) => {
      const custom = ev as CustomEvent<AdminTab>;
      if (custom.detail) {
        setTab(parseAdminTab(custom.detail));
      }
    };
    syncFromUrl();
    window.addEventListener(ADMIN_TAB_EVENT, onTabEvent);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener(ADMIN_TAB_EVENT, onTabEvent);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, []);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    dispatchAdminTab(next);
  };

  useEffect(() => {
    if (!authLoading && token && isAdminUser) {
      void loadTab(tab);
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, isAdminUser, tab, loadTab]);

  if (authLoading) {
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
          <Link href="/admin/login" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '520px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
          <p style={{ margin: 0 }}>{t.errors.FORBIDDEN}</p>
          <Link href={getDashboardPathForRole(user.role)} className="ks-btn ks-btn-primary">
            {t.dashboard.goToMyDashboard}
          </Link>
        </div>
      </div>
    );
  }

  const sidebarTabs: Array<{ key: AdminTab; label: string }> = [
    { key: 'OVERVIEW', label: t.nav.ownerDashboard },
    { key: 'USERS', label: t.nav.users },
    { key: 'SHOPS', label: t.nav.businesses },
    { key: 'VERIFICATION', label: t.nav.verification },
    { key: 'JOBS', label: t.nav.jobs },
    { key: 'CATEGORIES', label: t.nav.categories },
    { key: 'VILLAGES', label: t.nav.villages },
    { key: 'COMPLAINTS', label: t.nav.reports },
    { key: 'AUDIT', label: t.nav.auditLogs },
  ];

  const handleLogout = async () => {
    await logout();
    router.push('/admin/login');
  };

  return (
    <div className="ks-admin-shell">
      {/* Desktop Navy Sidebar */}
      <aside className="ks-admin-sidebar" aria-label="Admin sidebar">
        <div
          style={{
            fontWeight: 800,
            fontSize: '18px',
            padding: '8px 12px',
            color: 'var(--ks-pale-yellow)',
            borderBottom: '1px solid rgba(255,255,255,0.14)',
            marginBottom: '6px',
          }}
        >
          {t.admin.dashboardTitle}
        </div>
        {sidebarTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`ks-btn ${tab === item.key ? 'ks-btn-primary' : 'ks-btn-navy'}`}
            style={{ justifyContent: 'flex-start', minHeight: '44px' }}
            onClick={() => selectTab(item.key)}
          >
            {item.label}
          </button>
        ))}
        <div style={{ marginTop: 'auto', paddingTop: '12px' }}>
          <button
            type="button"
            className="ks-btn ks-btn-outline"
            style={{ width: '100%' }}
            onClick={() => void handleLogout()}
          >
            {t.nav.logout}
          </button>
        </div>
      </aside>

      {/* Mobile Scrollable Tab Bar */}
      <nav className="ks-admin-mobile-tabs" aria-label="Admin navigation tabs">
        {sidebarTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => selectTab(item.key)}
            className="ks-btn"
            style={{
              minHeight: '40px',
              padding: '6px 14px',
              fontSize: '13px',
              whiteSpace: 'nowrap',
              background: tab === item.key ? 'var(--ks-yellow)' : '#23496D',
              color: tab === item.key ? 'var(--ks-navy)' : '#FFFFFF',
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <section
        style={{
          flex: 1,
          padding: '20px 18px 32px',
          minWidth: 0,
          display: 'grid',
          gap: '16px',
          alignContent: 'start',
        }}
      >
        {!user.mfaVerified && (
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
                style={{ width: '150px' }}
              />
              <button
                type="button"
                className="ks-btn ks-btn-primary"
                onClick={async () => {
                  try {
                    await apiFetch('/auth/mfa/verify', {
                      method: 'POST',
                      token,
                      locale,
                      body: JSON.stringify({ code: mfaCode }),
                    });
                    await refreshAuth();
                    setStatusMsg(t.auth.sessionSaved);
                    void loadTab(tab);
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : t.errors.MFA_INVALID);
                  }
                }}
              >
                {t.auth.mfaVerify}
              </button>
              {!user.mfaEnabled && (
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  onClick={async () => {
                    const res = await apiFetch<{ secret: string }>('/auth/mfa/setup', {
                      method: 'POST',
                      token,
                      locale,
                    });
                    setMfaSetupSecret(res.secret);
                  }}
                >
                  {t.dashboard.mfaSetupBtn}
                </button>
              )}
            </div>
            {mfaSetupSecret && (
              <div className="ks-badge-warn">
                {t.dashboard.mfaSecretNotice} <strong>{mfaSetupSecret}</strong>
              </div>
            )}
          </div>
        )}

        {statusMsg && <div className="ks-badge-warn">{statusMsg}</div>}
        {error ? (
          <ErrorState message={error} onRetry={() => void loadTab(tab)} />
        ) : loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'OVERVIEW' && analytics && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <h1 style={{ margin: 0, fontSize: '22px', color: 'var(--ks-navy)' }}>
                  {t.admin.overviewHeading}
                </h1>

                {/* 4 KPI Stat Cards */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div className="ks-card" style={{ display: 'grid', gap: '4px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
                      {t.admin.totalWorkers}
                    </span>
                    <strong style={{ fontSize: '28px', color: 'var(--ks-navy)' }}>
                      {analytics.totalWorkers}
                    </strong>
                  </div>
                  <div className="ks-card" style={{ display: 'grid', gap: '4px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
                      {t.admin.shopsSummary}
                    </span>
                    <strong style={{ fontSize: '28px', color: 'var(--ks-navy)' }}>
                      {analytics.verifiedBusinesses} / {analytics.pendingVerifications}
                    </strong>
                  </div>
                  <div className="ks-card" style={{ display: 'grid', gap: '4px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
                      {t.business.activeJobs}
                    </span>
                    <strong style={{ fontSize: '28px', color: 'var(--ks-success)' }}>
                      {analytics.activeJobs}
                    </strong>
                  </div>
                  <div className="ks-card" style={{ display: 'grid', gap: '4px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
                      {t.dashboard.totalApplications}
                    </span>
                    <strong style={{ fontSize: '28px', color: 'var(--ks-navy)' }}>
                      {analytics.totalApplications}
                    </strong>
                  </div>
                </div>

                {/* 30-Day Trend Chart + Pending Tasks Card */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                    gap: '16px',
                  }}
                >
                  <div className="ks-card">
                    {charts ? (
                      <Admin30DayChart data={charts.dailyActivity} />
                    ) : (
                      <EmptyState message={t.admin.noItems} />
                    )}
                  </div>

                  <div
                    className="ks-card"
                    style={{ display: 'grid', gap: '12px', alignContent: 'start' }}
                  >
                    <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>
                      {t.admin.pendingTasks}
                    </strong>
                    <button
                      type="button"
                      onClick={() => selectTab('VERIFICATION')}
                      className="ks-btn ks-btn-outline"
                      style={{
                        justifyContent: 'space-between',
                        background: 'var(--ks-pale-yellow)',
                      }}
                    >
                      <span>
                        {analytics.pendingVerifications} {t.admin.pendingVerificationsTask}
                      </span>
                      <span>→</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('COMPLAINTS')}
                      className="ks-btn ks-btn-outline"
                      style={{ justifyContent: 'space-between' }}
                    >
                      <span>
                        {analytics.openReports} {t.admin.openReportsTask}
                      </span>
                      <span>→</span>
                    </button>

                    {charts && charts.categoryBreakdown.length > 0 && (
                      <div style={{ marginTop: '6px', display: 'grid', gap: '6px' }}>
                        <strong style={{ fontSize: '13px', color: 'var(--ks-navy)' }}>
                          {t.admin.categoryBreakdownTitle}
                        </strong>
                        {charts.categoryBreakdown.map((cb) => {
                          const catLabel =
                            cb.translations.find((tr) => tr.locale === locale)?.displayName ??
                            cb.translations[0]?.displayName ??
                            cb.slug;
                          return (
                            <div
                              key={cb.categoryId}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '13px',
                                color: 'var(--ks-text-muted)',
                              }}
                            >
                              <span>{catLabel}</span>
                              <strong style={{ color: 'var(--ks-navy)' }}>{cb.activeJobs}</strong>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'USERS' && (
              <AdminUsersSection
                users={users}
                roleFilter={userRoleFilter}
                onRoleFilterChange={setUserRoleFilter}
                onToggleStatus={async (id, nextStatus) => {
                  await apiFetch(`/admin/users/${id}/status`, {
                    method: 'PATCH',
                    token,
                    locale,
                    body: JSON.stringify({ status: nextStatus }),
                  });
                  void loadTab('USERS');
                }}
              />
            )}

            {tab === 'SHOPS' && (
              <AdminShopsSection
                shops={shops}
                statusFilter={shopStatusFilter}
                onStatusFilterChange={setShopStatusFilter}
                onDecision={async (id, action, reason) => {
                  await apiFetch(`/admin/businesses/${id}/decision`, {
                    method: 'POST',
                    token,
                    locale,
                    body: JSON.stringify({ action, reason }),
                  });
                  void loadTab('SHOPS');
                }}
              />
            )}

            {tab === 'VERIFICATION' && (
              <AdminVerificationSection
                queue={queue}
                queueStatus={queueStatus}
                onQueueStatusChange={setQueueStatus}
                onDecision={async (id, action, reason) => {
                  await apiFetch(`/admin/businesses/${id}/decision`, {
                    method: 'POST',
                    token,
                    locale,
                    body: JSON.stringify({ action, reason }),
                  });
                  void loadTab('VERIFICATION');
                }}
              />
            )}

            {tab === 'JOBS' && (
              <AdminJobsSection
                jobs={jobs}
                statusFilter={jobStatusFilter}
                onStatusFilterChange={setJobStatusFilter}
                onModerate={async (id, nextStatus) => {
                  await apiFetch(`/admin/jobs/${id}/status`, {
                    method: 'PATCH',
                    token,
                    locale,
                    body: JSON.stringify({ status: nextStatus }),
                  });
                  void loadTab('JOBS');
                }}
              />
            )}

            {tab === 'CATEGORIES' && (
              <AdminCategoriesSection
                categories={categories}
                onCreateCategory={async (slug, enName, mrName) => {
                  await apiFetch('/admin/categories', {
                    method: 'POST',
                    token,
                    locale,
                    body: JSON.stringify({
                      slug,
                      canonicalName: enName,
                      translations: [
                        { locale: 'en', displayName: enName, needsNativeReview: false },
                        {
                          locale: 'mr',
                          displayName: mrName || enName,
                          needsNativeReview: true,
                        },
                      ],
                    }),
                  });
                  void loadTab('CATEGORIES');
                }}
                onToggleCategory={async (id, nextActive) => {
                  await apiFetch(`/admin/categories/${id}`, {
                    method: 'PATCH',
                    token,
                    locale,
                    body: JSON.stringify({ isActive: nextActive }),
                  });
                  void loadTab('CATEGORIES');
                }}
              />
            )}

            {tab === 'VILLAGES' && (
              <AdminVillagesSection
                villages={villages}
                onCreateVillage={async (payload) => {
                  await apiFetch('/admin/villages', {
                    method: 'POST',
                    token,
                    locale,
                    body: JSON.stringify(payload),
                  });
                  void loadTab('VILLAGES');
                }}
                onToggleVillage={async (id, isActive) => {
                  await apiFetch(`/admin/villages/${id}`, {
                    method: 'PATCH',
                    token,
                    locale,
                    body: JSON.stringify({ isActive }),
                  });
                  void loadTab('VILLAGES');
                }}
              />
            )}

            {tab === 'COMPLAINTS' && (
              <AdminComplaintsSection
                reports={reports}
                onUpdateStatus={async (id, nextStatus) => {
                  await apiFetch(`/admin/reports/${id}`, {
                    method: 'PATCH',
                    token,
                    locale,
                    body: JSON.stringify({
                      status: nextStatus,
                      resolutionNote: `Updated to ${nextStatus}`,
                    }),
                  });
                  void loadTab('COMPLAINTS');
                }}
              />
            )}

            {tab === 'AUDIT' && (
              <AdminAuditLogsSection
                logs={auditLogs}
                entityFilter={auditEntityFilter}
                onEntityFilterChange={setAuditEntityFilter}
              />
            )}
          </>
        )}

        <div
          role="contentinfo"
          style={{
            marginTop: '12px',
            padding: '16px',
            borderRadius: '14px',
            background: 'var(--ks-navy)',
            color: '#E2E8F0',
            borderTop: '3px solid var(--ks-yellow)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '12.5px', lineHeight: 1.5 }}>
            <strong style={{ color: '#FFFFFF' }}>
              {t.common.appName} — {t.admin.dashboardTitle}
            </strong>
            <div style={{ color: 'var(--ks-pale-yellow)' }}>{t.common.yeolaNotice}</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['OVERVIEW', 'VERIFICATION', 'COMPLAINTS', 'AUDIT'] as AdminTab[]).map((k) => {
              const found = sidebarTabs.find((x) => x.key === k);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    selectTab(k);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    background: tab === k ? 'var(--ks-yellow)' : 'rgba(255,255,255,0.12)',
                    color: tab === k ? 'var(--ks-navy)' : '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {found?.label ?? k}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
