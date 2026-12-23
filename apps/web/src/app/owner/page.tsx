'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PaymentType, UserRole, WorkMode } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

interface BusinessItem {
  id: string;
  name: string;
  businessType: string;
  verificationStatus: string;
  rejectionReason: string | null;
  correctionNotes: string | null;
  locations: Array<{
    id: string;
    branchName: string;
    villageId: string;
    verificationStatus: string;
  }>;
  _count?: { jobs: number };
}

interface OwnerJobItem {
  id: string;
  title: string;
  status: string;
  rateAmount: string | number;
  paymentUnit: string;
  workerCount: number;
  acceptedCount?: number;
}

interface OwnerApplicationItem {
  id: string;
  status: string;
  pendingDurationHours: number;
  contactUnlocked: boolean;
  job: {
    id: string;
    title: string;
    workerCount: number;
    acceptedCount: number;
    rateAmount?: number;
    paymentUnit?: string;
  };
  worker: {
    displayName: string;
    experienceLevel: string;
    availabilityStatus: string;
    village: { canonicalName: string; marathiName: string | null } | null;
  };
}

export default function OwnerPortalPage() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [businesses, setBusinesses] = useState<BusinessItem[]>([]);
  const [selectedBizId, setSelectedBizId] = useState<string>('');
  const [jobs, setJobs] = useState<OwnerJobItem[]>([]);
  const [applications, setApplications] = useState<OwnerApplicationItem[]>([]);
  const [appContacts, setAppContacts] = useState<
    Record<string, { phone: string | null; whatsappUri: string | null }>
  >({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Business registration form
  const [bizName, setBizName] = useState('');
  const [bizType, setBizType] = useState('');
  const [bizCatId, setBizCatId] = useState('');
  const [bizVillageId, setBizVillageId] = useState('');
  const [bizAddress, setBizAddress] = useState('');

  // Post job form
  const [jobTitle, setJobTitle] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [jobCatId, setJobCatId] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>(PaymentType.PER_PIECE);
  const [rateAmount, setRateAmount] = useState('150');
  const [paymentUnit, setPaymentUnit] = useState('per 100 sarees');
  const [workerCount, setWorkerCount] = useState('2');
  const [workMode, setWorkMode] = useState<WorkMode>(WorkMode.ONSITE);

  useEffect(() => {
    apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale })
      .then((cats) => {
        setCategories(cats);
        if (cats[0]) {
          setBizCatId((prev) => prev || cats[0].id);
          setJobCatId((prev) => prev || cats[0].id);
        }
      })
      .catch(() => setCategories([]));
    apiFetch<ApiVillageItem[]>('/service-area/villages', { locale })
      .then((vs) => {
        setVillages(vs);
        if (vs[0]) setBizVillageId((prev) => prev || vs[0].id);
      })
      .catch(() => setVillages([]));
  }, [locale]);

  const loadBusinesses = async (authToken: string) => {
    try {
      const list = await apiFetch<BusinessItem[]>('/businesses/mine', { token: authToken, locale });
      setBusinesses(list);
      if (list[0]) {
        setSelectedBizId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.UNAUTHORIZED);
    }
  };

  useEffect(() => {
    if (token && user && user.role === UserRole.BUSINESS_OWNER) {
      void loadBusinesses(token);
    }
  }, [token, user]);

  useEffect(() => {
    if (!token || !selectedBizId) return;
    apiFetch<OwnerJobItem[]>(`/businesses/${selectedBizId}/jobs`, { token, locale })
      .then(setJobs)
      .catch(() => setJobs([]));
    apiFetch<{ items: OwnerApplicationItem[] }>(`/businesses/${selectedBizId}/applications`, {
      token,
      locale,
    })
      .then((res) => setApplications(res.items))
      .catch(() => setApplications([]));
  }, [token, selectedBizId, locale]);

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
          <Link href="/login?role=BUSINESS_OWNER" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== UserRole.BUSINESS_OWNER) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px', maxWidth: '520px' }}>
          <p style={{ margin: 0 }}>{t.dashboard.wrongRoleNotice}</p>
          <Link href={getDashboardPathForRole(user.role)} className="ks-btn ks-btn-primary">
            {t.dashboard.goToMyDashboard}
          </Link>
        </div>
      </div>
    );
  }

  const handleRegisterBusiness = async () => {
    setStatusMsg(null);
    try {
      await apiFetch('/businesses', {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({
          name: bizName,
          businessType: bizType,
          primaryCategoryId: bizCatId,
          primaryLocation: {
            branchName: 'Main Branch',
            villageId: bizVillageId,
            addressLine: bizAddress,
          },
        }),
      });
      setBizName('');
      setBizType('');
      setBizAddress('');
      setStatusMsg(t.dashboard.businessCreatedSuccess);
      await loadBusinesses(token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    }
  };

  const handlePostJob = async () => {
    if (!selectedBizId) return;
    const biz = businesses.find((b) => b.id === selectedBizId);
    const locId = biz?.locations[0]?.id;
    if (!locId) return;

    setStatusMsg(null);
    try {
      await apiFetch(`/businesses/${selectedBizId}/jobs`, {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({
          businessLocationId: locId,
          categoryId: jobCatId,
          title: jobTitle,
          description: jobDesc,
          workerCount: Number(workerCount),
          paymentType,
          rateAmount: Number(rateAmount),
          paymentUnit,
          workMode,
          publishNow: true,
        }),
      });
      setJobTitle('');
      setJobDesc('');
      setStatusMsg(t.dashboard.jobPostedSuccess);
      const refreshed = await apiFetch<OwnerJobItem[]>(`/businesses/${selectedBizId}/jobs`, {
        token,
        locale,
      });
      setJobs(refreshed);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.errors.BUSINESS_NOT_VERIFIED);
    }
  };

  const totalFilledSlots = jobs.reduce((sum, j) => sum + (j.acceptedCount ?? 0), 0);

  return (
    <div className="ks-container" style={{ padding: '24px 16px', display: 'grid', gap: '20px' }}>
      <h1 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.business.portalTitle}</h1>
      {statusMsg && <div className="ks-badge-warn">{statusMsg}</div>}

      {/* Screen 6 Owner KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
        }}
      >
        <div className="ks-card">
          <div style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
            {t.business.totalJobs}
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--ks-navy)' }}>
            {jobs.length}
          </div>
        </div>
        <div className="ks-card">
          <div style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
            {t.dashboard.totalApplications}
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--ks-navy)' }}>
            {applications.length}
          </div>
        </div>
        <div className="ks-card">
          <div style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
            {t.dashboard.filledSlots}
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--ks-navy)' }}>
            {totalFilledSlots}
          </div>
        </div>
      </div>

      <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.business.myBusinesses}</h2>
        {businesses.map((b) => (
          <div
            key={b.id}
            style={{
              padding: '12px',
              border: '1px solid var(--ks-border)',
              borderRadius: '10px',
              display: 'grid',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div>
                <strong>{b.name}</strong> ({b.businessType}) — {b.verificationStatus}
              </div>
              <button
                type="button"
                className={`ks-btn ${selectedBizId === b.id ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                onClick={() => setSelectedBizId(b.id)}
              >
                {b.verificationStatus}
              </button>
            </div>
            {b.verificationStatus === 'PENDING' && (
              <div className="ks-badge-warn">{t.business.pendingBadge}</div>
            )}
            {b.verificationStatus === 'VERIFIED' && (
              <div style={{ fontSize: '13px', color: 'var(--ks-success)' }}>
                {t.business.verifiedBadge}
              </div>
            )}
            {(b.verificationStatus === 'REJECTED' || b.verificationStatus === 'SUSPENDED') && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ color: 'var(--ks-error)', fontSize: '13px' }}>
                  {b.rejectionReason ?? b.correctionNotes ?? t.business.rejectedBadge}
                </span>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  onClick={async () => {
                    const reason = window.prompt(t.reports.submitAppeal);
                    if (!reason || reason.trim().length < 10) return;
                    await apiFetch(`/businesses/${b.id}/appeal`, {
                      method: 'POST',
                      token,
                      locale,
                      body: JSON.stringify({ reason }),
                    });
                    setStatusMsg(t.reports.submitAppeal);
                  }}
                >
                  {t.reports.submitAppeal}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '20px',
        }}
      >
        <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
          <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.business.registerTitle}</h2>
          <input
            className="ks-input"
            placeholder={t.business.businessName}
            value={bizName}
            onChange={(e) => setBizName(e.target.value)}
          />
          <input
            className="ks-input"
            placeholder={t.business.businessType}
            value={bizType}
            onChange={(e) => setBizType(e.target.value)}
          />
          <select
            className="ks-input"
            value={bizCatId}
            onChange={(e) => setBizCatId(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <select
            className="ks-input"
            value={bizVillageId}
            onChange={(e) => setBizVillageId(e.target.value)}
          >
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.marathiName ?? v.canonicalName}
              </option>
            ))}
          </select>
          <input
            className="ks-input"
            placeholder={t.business.addressLine}
            value={bizAddress}
            onChange={(e) => setBizAddress(e.target.value)}
          />
          <button type="button" className="ks-btn ks-btn-primary" onClick={handleRegisterBusiness}>
            {t.business.submitForVerification}
          </button>
        </div>

        <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
          <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.business.postNewJob}</h2>
          <select
            className="ks-input"
            value={jobCatId}
            onChange={(e) => setJobCatId(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <input
            className="ks-input"
            placeholder={t.jobs.jobTitleLabel}
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
          />
          <textarea
            className="ks-input"
            style={{ minHeight: '90px' }}
            placeholder={t.jobs.jobDescriptionLabel}
            value={jobDesc}
            onChange={(e) => setJobDesc(e.target.value)}
          />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              [PaymentType.DAILY, t.jobs.daily],
              [PaymentType.MONTHLY, t.jobs.monthly],
              [PaymentType.PER_PIECE, t.jobs.perPiece],
              [PaymentType.HOURLY, t.jobs.hourly],
              [PaymentType.FIXED, t.jobs.fixed],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`ks-btn ${paymentType === val ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                onClick={() => setPaymentType(val as PaymentType)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <input
              className="ks-input"
              type="number"
              placeholder={t.jobs.rateAmountLabel}
              value={rateAmount}
              onChange={(e) => setRateAmount(e.target.value)}
            />
            <input
              className="ks-input"
              type="number"
              placeholder={t.jobs.workerCountLabel}
              value={workerCount}
              onChange={(e) => setWorkerCount(e.target.value)}
            />
          </div>
          <input
            className="ks-input"
            placeholder={t.jobs.paymentUnitLabel}
            value={paymentUnit}
            onChange={(e) => setPaymentUnit(e.target.value)}
          />
          <select
            className="ks-input"
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value as WorkMode)}
          >
            <option value={WorkMode.ONSITE}>{t.jobs.onsite}</option>
            <option value={WorkMode.REMOTE}>{t.jobs.remote}</option>
            <option value={WorkMode.HYBRID}>{t.jobs.hybrid}</option>
          </select>
          <button type="button" className="ks-btn ks-btn-navy" onClick={handlePostJob}>
            {t.jobs.publishJob}
          </button>
        </div>
      </div>

      <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.business.activeJobs}</h2>
        {jobs.map((j) => (
          <div
            key={j.id}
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
              <strong>{j.title}</strong> — ₹{j.rateAmount}/{j.paymentUnit} ({j.status})
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="ks-btn ks-btn-outline"
                onClick={async () => {
                  await apiFetch(`/jobs/${j.id}/pause`, { method: 'POST', token, locale });
                  const refreshed = await apiFetch<OwnerJobItem[]>(
                    `/businesses/${selectedBizId}/jobs`,
                    { token, locale },
                  );
                  setJobs(refreshed);
                }}
              >
                {t.jobs.pauseJob}
              </button>
              <button
                type="button"
                className="ks-btn ks-btn-outline"
                onClick={async () => {
                  await apiFetch(`/jobs/${j.id}/close`, { method: 'POST', token, locale });
                  const refreshed = await apiFetch<OwnerJobItem[]>(
                    `/businesses/${selectedBizId}/jobs`,
                    { token, locale },
                  );
                  setJobs(refreshed);
                }}
              >
                {t.jobs.closeJob}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.applications.applicantsTitle} ({applications.length})
        </h2>
        {applications.map((app) => (
          <div
            key={app.id}
            style={{
              padding: '12px',
              border: '1px solid var(--ks-border)',
              borderRadius: '10px',
              display: 'grid',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div>
                <strong>{app.worker.displayName}</strong> — {app.job.title} ({app.job.acceptedCount}
                /{app.job.workerCount})
              </div>
              <span>
                {app.status}
                {app.pendingDurationHours > 0
                  ? ` • ${t.applications.pendingDurationHours}: ${app.pendingDurationHours}`
                  : ''}
              </span>
            </div>
            <div style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
              {app.worker.village?.marathiName ?? app.worker.village?.canonicalName ?? ''} •{' '}
              {app.worker.experienceLevel} • {app.worker.availabilityStatus}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {app.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    onClick={async () => {
                      try {
                        await apiFetch(`/applications/${app.id}/decision`, {
                          method: 'POST',
                          token,
                          locale,
                          body: JSON.stringify({ decision: 'ACCEPT', ownerContactConsent: true }),
                        });
                        const res = await apiFetch<{ items: OwnerApplicationItem[] }>(
                          `/businesses/${selectedBizId}/applications`,
                          { token, locale },
                        );
                        setApplications(res.items);
                      } catch (err) {
                        setStatusMsg(
                          err instanceof Error ? err.message : t.errors.CAPACITY_EXCEEDED,
                        );
                      }
                    }}
                  >
                    {t.applications.acceptButton}
                  </button>
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    onClick={async () => {
                      if (!window.confirm(t.applications.confirmRejectPrompt)) return;
                      await apiFetch(`/applications/${app.id}/decision`, {
                        method: 'POST',
                        token,
                        locale,
                        body: JSON.stringify({ decision: 'REJECT' }),
                      });
                      const res = await apiFetch<{ items: OwnerApplicationItem[] }>(
                        `/businesses/${selectedBizId}/applications`,
                        { token, locale },
                      );
                      setApplications(res.items);
                    }}
                  >
                    {t.applications.rejectButton}
                  </button>
                </>
              )}
              {app.status === 'ACCEPTED' && (
                <>
                  <button
                    type="button"
                    className="ks-btn ks-btn-navy"
                    onClick={async () => {
                      try {
                        const c = await apiFetch<{
                          phone: string | null;
                          whatsappUri: string | null;
                        }>(`/applications/${app.id}/contact`, { token, locale });
                        setAppContacts((prev) => ({ ...prev, [app.id]: c }));
                      } catch (err) {
                        setStatusMsg(err instanceof Error ? err.message : t.contact.consentPending);
                      }
                    }}
                  >
                    {t.contact.approvedContactTitle}
                  </button>
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    onClick={async () => {
                      await apiFetch(`/applications/${app.id}/decision`, {
                        method: 'POST',
                        token,
                        locale,
                        body: JSON.stringify({ decision: 'CANCEL_ACCEPTANCE' }),
                      });
                      const res = await apiFetch<{ items: OwnerApplicationItem[] }>(
                        `/businesses/${selectedBizId}/applications`,
                        { token, locale },
                      );
                      setApplications(res.items);
                    }}
                  >
                    {t.applications.cancelAcceptanceButton}
                  </button>
                </>
              )}
            </div>
            {appContacts[app.id] && (
              <div className="ks-badge-warn">
                {appContacts[app.id].phone}{' '}
                {appContacts[app.id].whatsappUri && (
                  <a href={appContacts[app.id].whatsappUri!} target="_blank" rel="noreferrer">
                    • {t.contact.whatsappOption}
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
