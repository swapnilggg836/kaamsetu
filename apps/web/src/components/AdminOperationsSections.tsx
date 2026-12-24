'use client';

import { useState } from 'react';
import {
  BusinessVerificationStatus,
  JobStatus,
  ReportStatus,
  UserRole,
  UserStatus,
} from '@kaamsetu/shared';
import { useI18n } from './I18nProvider';
import { EmptyState } from './ScreenState';
import { ApiCategoryItem, ApiVillageItem } from '@/lib/api';

export interface AdminUserRow {
  id: string;
  mobileMasked: string;
  role: UserRole;
  status: UserStatus;
  preferredLanguage: string;
  createdAt: string;
  displayName: string | null;
  businessCount: number;
}

export interface AdminBusinessRow {
  id: string;
  name: string;
  businessType: string;
  verificationStatus: BusinessVerificationStatus;
  riskFlags: string[];
  createdAt: string;
  _count?: { jobs: number; locations: number };
}

export interface AdminJobRow {
  id: string;
  title: string;
  status: JobStatus;
  workerCount: number;
  acceptedCount: number;
  rateAmount: number;
  paymentUnit: string;
  business: { id: string; name: string };
  village: { canonicalName: string; marathiName: string | null };
}

export interface AdminReportRow {
  id: string;
  targetType: string;
  category: string;
  severity: string;
  status: ReportStatus;
  description: string;
  createdAt: string;
}

export interface AdminAuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorRole: string;
  createdAt: string;
}

export function AdminUsersSection({
  users,
  roleFilter,
  onRoleFilterChange,
  onToggleStatus,
}: {
  users: AdminUserRow[];
  roleFilter: string;
  onRoleFilterChange: (role: string) => void;
  onToggleStatus: (id: string, nextStatus: 'ACTIVE' | 'SUSPENDED') => void;
}) {
  const { t } = useI18n();
  const roleLabel = (role: string) => {
    if (role === UserRole.WORKER) return t.auth.roleWorker;
    if (role === UserRole.BUSINESS_OWNER) return t.auth.roleOwner;
    if (role === UserRole.ADMIN) return t.admin.roleAdmin;
    return role;
  };
  const statusLabel = (st: string) =>
    st === UserStatus.ACTIVE ? t.admin.statusActive : t.admin.statusSuspended;
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.nav.users} ({users.length})
        </h2>
        <select
          className="ks-input"
          style={{ width: 'auto', minHeight: '42px' }}
          value={roleFilter}
          onChange={(e) => onRoleFilterChange(e.target.value)}
        >
          <option value="">{t.jobs.filterAll}</option>
          <option value={UserRole.WORKER}>{t.auth.roleWorker}</option>
          <option value={UserRole.BUSINESS_OWNER}>{t.auth.roleOwner}</option>
          <option value={UserRole.ADMIN}>{t.admin.roleAdmin}</option>
        </select>
      </div>

      {users.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {users.map((u) => (
            <div
              key={u.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong style={{ color: 'var(--ks-navy)' }}>
                  {u.displayName ?? u.mobileMasked}
                </strong>{' '}
                <span
                  className="ks-pill"
                  style={{ background: '#F1F5F9', color: 'var(--ks-navy)' }}
                >
                  {roleLabel(u.role)}
                </span>{' '}
                <span
                  className="ks-pill"
                  style={{
                    background: u.status === UserStatus.ACTIVE ? 'var(--ks-success-bg)' : '#FEE2E2',
                    color: u.status === UserStatus.ACTIVE ? 'var(--ks-success)' : 'var(--ks-error)',
                  }}
                >
                  {statusLabel(u.status)}
                </span>
                <div
                  style={{ fontSize: '12.5px', color: 'var(--ks-text-muted)', marginTop: '4px' }}
                >
                  {u.mobileMasked} • {u.preferredLanguage.toUpperCase()} • {u.businessCount}{' '}
                  {t.nav.businesses}
                </div>
              </div>
              {u.role !== UserRole.ADMIN && (
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '42px' }}
                  onClick={() =>
                    onToggleStatus(
                      u.id,
                      u.status === UserStatus.ACTIVE ? UserStatus.SUSPENDED : UserStatus.ACTIVE,
                    )
                  }
                >
                  {u.status === UserStatus.ACTIVE
                    ? t.admin.suspendUserAction
                    : t.admin.activateUserAction}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminShopsSection({
  shops,
  statusFilter,
  onStatusFilterChange,
  onDecision,
}: {
  shops: AdminBusinessRow[];
  statusFilter: string;
  onStatusFilterChange: (st: string) => void;
  onDecision: (
    id: string,
    action: 'VERIFY' | 'REJECT' | 'REQUEST_CORRECTION' | 'SUSPEND' | 'REINSTATE',
    reason: string,
  ) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.nav.businesses} ({shops.length})
        </h2>
        <select
          className="ks-input"
          style={{ width: 'auto', minHeight: '42px' }}
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="">{t.jobs.filterAll}</option>
          <option value={BusinessVerificationStatus.VERIFIED}>{t.admin.statusVerified}</option>
          <option value={BusinessVerificationStatus.PENDING}>{t.admin.statusPending}</option>
          <option value={BusinessVerificationStatus.REJECTED}>{t.admin.statusRejected}</option>
          <option value={BusinessVerificationStatus.SUSPENDED}>{t.admin.statusSuspended}</option>
        </select>
      </div>

      {shops.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {shops.map((b) => (
            <div
              key={b.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div>
                <strong style={{ color: 'var(--ks-navy)' }}>{b.name}</strong> ({b.businessType}){' '}
                <span
                  className="ks-pill"
                  style={{
                    background:
                      b.verificationStatus === 'VERIFIED'
                        ? 'var(--ks-success-bg)'
                        : b.verificationStatus === 'PENDING'
                          ? 'var(--ks-pale-yellow)'
                          : '#FEE2E2',
                    color:
                      b.verificationStatus === 'VERIFIED'
                        ? 'var(--ks-success)'
                        : b.verificationStatus === 'PENDING'
                          ? '#92400E'
                          : 'var(--ks-error)',
                  }}
                >
                  {b.verificationStatus === BusinessVerificationStatus.VERIFIED
                    ? t.admin.statusVerified
                    : b.verificationStatus === BusinessVerificationStatus.PENDING
                      ? t.admin.statusPending
                      : b.verificationStatus === BusinessVerificationStatus.SUSPENDED
                        ? t.admin.statusSuspended
                        : t.admin.statusRejected}
                </span>
                <div
                  style={{ fontSize: '12.5px', color: 'var(--ks-text-muted)', marginTop: '4px' }}
                >
                  {b._count?.jobs ?? 0} {t.nav.jobs}
                  {b.riskFlags.length > 0 ? ` • Flags: ${b.riskFlags.join(', ')}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {b.verificationStatus !== 'VERIFIED' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    style={{ minHeight: '42px' }}
                    onClick={() =>
                      onDecision(
                        b.id,
                        b.verificationStatus === 'SUSPENDED' ? 'REINSTATE' : 'VERIFY',
                        'Verified via admin shops panel',
                      )
                    }
                  >
                    {b.verificationStatus === 'SUSPENDED'
                      ? t.admin.reinstateAction
                      : t.admin.verifyAction}
                  </button>
                )}
                {b.verificationStatus !== 'SUSPENDED' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '42px', color: 'var(--ks-error)', borderColor: '#FECACA' }}
                    onClick={() =>
                      onDecision(b.id, 'SUSPEND', 'Suspended pending compliance review')
                    }
                  >
                    {t.admin.suspendAction}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminVerificationSection({
  queue,
  queueStatus,
  onQueueStatusChange,
  onDecision,
}: {
  queue: AdminBusinessRow[];
  queueStatus: BusinessVerificationStatus;
  onQueueStatusChange: (st: BusinessVerificationStatus) => void;
  onDecision: (
    id: string,
    action: 'VERIFY' | 'REJECT' | 'REQUEST_CORRECTION' | 'SUSPEND',
    reason: string,
  ) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.admin.verificationQueueTitle} ({queue.length})
        </h2>
        <select
          className="ks-input"
          style={{ width: 'auto', minHeight: '42px' }}
          value={queueStatus}
          onChange={(e) => onQueueStatusChange(e.target.value as BusinessVerificationStatus)}
        >
          <option value={BusinessVerificationStatus.PENDING}>{t.admin.statusPending}</option>
          <option value={BusinessVerificationStatus.REJECTED}>{t.admin.statusRejected}</option>
          <option value={BusinessVerificationStatus.SUSPENDED}>{t.admin.statusSuspended}</option>
          <option value={BusinessVerificationStatus.VERIFIED}>{t.admin.statusVerified}</option>
        </select>
      </div>

      {queue.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {queue.map((b) => (
            <div
              key={b.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div>
                <strong style={{ color: 'var(--ks-navy)' }}>{b.name}</strong> ({b.businessType}) •{' '}
                {b.verificationStatus === BusinessVerificationStatus.VERIFIED
                  ? t.admin.statusVerified
                  : b.verificationStatus === BusinessVerificationStatus.PENDING
                    ? t.admin.statusPending
                    : b.verificationStatus === BusinessVerificationStatus.SUSPENDED
                      ? t.admin.statusSuspended
                      : t.admin.statusRejected}
                {b.riskFlags.length > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--ks-error)', marginTop: '4px' }}>
                    {b.riskFlags.join(', ')}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ks-btn ks-btn-primary"
                  style={{ minHeight: '42px' }}
                  onClick={() => onDecision(b.id, 'VERIFY', 'Verified via admin queue')}
                >
                  {t.admin.verifyAction}
                </button>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '42px' }}
                  onClick={() =>
                    onDecision(
                      b.id,
                      'REQUEST_CORRECTION',
                      'Please review and update shop address details in Yeola Taluka',
                    )
                  }
                >
                  {t.admin.requestCorrectionAction}
                </button>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '42px', color: 'var(--ks-error)', borderColor: '#FECACA' }}
                  onClick={() => onDecision(b.id, 'REJECT', 'Incomplete or invalid shop details')}
                >
                  {t.admin.rejectAction}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminJobsSection({
  jobs,
  statusFilter,
  onStatusFilterChange,
  onModerate,
}: {
  jobs: AdminJobRow[];
  statusFilter: string;
  onStatusFilterChange: (st: string) => void;
  onModerate: (id: string, status: 'ACTIVE' | 'PAUSED' | 'CLOSED') => void;
}) {
  const { t } = useI18n();
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.nav.jobs} ({jobs.length})
        </h2>
        <select
          className="ks-input"
          style={{ width: 'auto', minHeight: '42px' }}
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="">{t.jobs.filterAll}</option>
          <option value={JobStatus.ACTIVE}>{t.jobs.statusACTIVE}</option>
          <option value={JobStatus.PAUSED}>{t.jobs.statusPAUSED}</option>
          <option value={JobStatus.CLOSED}>{t.jobs.statusCLOSED}</option>
        </select>
      </div>

      {jobs.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {jobs.map((j) => (
            <div
              key={j.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div>
                <strong style={{ color: 'var(--ks-navy)' }}>{j.title}</strong> (
                {j.status === JobStatus.ACTIVE
                  ? t.jobs.statusACTIVE
                  : j.status === JobStatus.PAUSED
                    ? t.jobs.statusPAUSED
                    : t.jobs.statusCLOSED}
                )
                <div style={{ fontSize: '13px', color: 'var(--ks-text-muted)', marginTop: '3px' }}>
                  {j.business.name} • {j.village.marathiName ?? j.village.canonicalName} • ₹
                  {j.rateAmount}/{j.paymentUnit} ({j.acceptedCount}/{j.workerCount})
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {j.status !== 'ACTIVE' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    style={{ minHeight: '40px' }}
                    onClick={() => onModerate(j.id, 'ACTIVE')}
                  >
                    {t.jobs.resumeJob}
                  </button>
                )}
                {j.status === 'ACTIVE' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '40px' }}
                    onClick={() => onModerate(j.id, 'PAUSED')}
                  >
                    {t.jobs.pauseJob}
                  </button>
                )}
                {j.status !== 'CLOSED' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '40px', color: 'var(--ks-error)', borderColor: '#FECACA' }}
                    onClick={() => onModerate(j.id, 'CLOSED')}
                  >
                    {t.jobs.closeJob}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminVillagesSection({
  villages,
  onCreateVillage,
  onToggleVillage,
}: {
  villages: Array<ApiVillageItem & { isActive?: boolean }>;
  onCreateVillage: (payload: {
    canonicalName: string;
    marathiName?: string;
    hindiName?: string;
    pincode?: string;
  }) => Promise<void>;
  onToggleVillage: (id: string, isActive: boolean) => void;
}) {
  const { t } = useI18n();
  const [canonicalName, setCanonicalName] = useState('');
  const [marathiName, setMarathiName] = useState('');
  const [hindiName, setHindiName] = useState('');
  const [pincode, setPincode] = useState('');

  return (
    <div className="ks-card" style={{ display: 'grid', gap: '16px' }}>
      <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
        {t.admin.serviceAreaTitle} ({villages.length})
      </h2>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onCreateVillage({
            canonicalName,
            ...(marathiName.trim() ? { marathiName: marathiName.trim() } : {}),
            ...(hindiName.trim() ? { hindiName: hindiName.trim() } : {}),
            ...(pincode.trim() ? { pincode: pincode.trim() } : {}),
          });
          setCanonicalName('');
          setMarathiName('');
          setHindiName('');
          setPincode('');
        }}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '10px',
          background: 'var(--ks-bg)',
          padding: '14px',
          borderRadius: '12px',
        }}
      >
        <input
          className="ks-input"
          required
          minLength={2}
          placeholder={t.admin.villageCanonicalLabel}
          value={canonicalName}
          onChange={(e) => setCanonicalName(e.target.value)}
        />
        <input
          className="ks-input"
          placeholder={t.admin.villageMarathiLabel}
          value={marathiName}
          onChange={(e) => setMarathiName(e.target.value)}
        />
        <input
          className="ks-input"
          placeholder={t.admin.villageHindiLabel}
          value={hindiName}
          onChange={(e) => setHindiName(e.target.value)}
        />
        <input
          className="ks-input"
          placeholder={t.admin.pincodeLabel}
          value={pincode}
          onChange={(e) => setPincode(e.target.value)}
        />
        <button type="submit" className="ks-btn ks-btn-primary">
          {t.common.save}
        </button>
      </form>

      {villages.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '8px' }}>
          {villages.map((v) => {
            const active = v.isActive !== false;
            return (
              <div
                key={v.id}
                style={{
                  padding: '12px',
                  border: '1px solid var(--ks-border)',
                  borderRadius: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--ks-navy)' }}>
                    {v.marathiName ?? v.canonicalName}
                  </strong>{' '}
                  <span style={{ fontSize: '13px', color: 'var(--ks-text-muted)' }}>
                    ({v.canonicalName}
                    {v.pincode ? ` • ${v.pincode}` : ''})
                  </span>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                    {v.isPlaceholder && (
                      <span
                        className="ks-badge-warn"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                      >
                        {t.admin.placeholderBadge}
                      </span>
                    )}
                    <span
                      className="ks-pill"
                      style={{
                        background: active ? 'var(--ks-success-bg)' : '#E2E8F0',
                        color: active ? 'var(--ks-success)' : '#475569',
                      }}
                    >
                      {active ? t.admin.statusActive : t.admin.statusInactive}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '40px' }}
                  onClick={() => onToggleVillage(v.id, !active)}
                >
                  {active ? t.admin.retireCategory : t.admin.activateCategory}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminComplaintsSection({
  reports,
  onUpdateStatus,
}: {
  reports: AdminReportRow[];
  onUpdateStatus: (id: string, status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED') => void;
}) {
  const { t } = useI18n();
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
      <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
        {t.reports.moderationQueue} ({reports.length})
      </h2>
      {reports.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {reports.map((r) => (
            <div
              key={r.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ flex: '1 1 280px' }}>
                <strong style={{ color: 'var(--ks-navy)' }}>{r.category}</strong> [{r.severity}] (
                {r.status === 'OPEN'
                  ? t.reports.statusOPEN
                  : r.status === 'IN_REVIEW'
                    ? t.reports.statusIN_REVIEW
                    : r.status === 'RESOLVED'
                      ? t.reports.statusRESOLVED
                      : t.reports.statusDISMISSED}
                )
                <div
                  style={{ fontSize: '13.5px', color: 'var(--ks-text-muted)', marginTop: '4px' }}
                >
                  {r.description}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {r.status === 'OPEN' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '40px' }}
                    onClick={() => onUpdateStatus(r.id, 'IN_REVIEW')}
                  >
                    {t.admin.inReviewAction}
                  </button>
                )}
                {r.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-primary"
                    style={{ minHeight: '40px' }}
                    onClick={() => onUpdateStatus(r.id, 'RESOLVED')}
                  >
                    {t.admin.resolveAction}
                  </button>
                )}
                {r.status !== 'DISMISSED' && r.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '40px' }}
                    onClick={() => onUpdateStatus(r.id, 'DISMISSED')}
                  >
                    {t.admin.dismissAction}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminCategoriesSection({
  categories,
  onCreateCategory,
  onToggleCategory,
}: {
  categories: ApiCategoryItem[];
  onCreateCategory: (slug: string, enName: string, mrName: string) => Promise<void>;
  onToggleCategory: (id: string, nextActive: boolean) => void;
}) {
  const { t } = useI18n();
  const [slug, setSlug] = useState('');
  const [enName, setEnName] = useState('');
  const [mrName, setMrName] = useState('');

  return (
    <div className="ks-card" style={{ display: 'grid', gap: '16px' }}>
      <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.admin.categoriesTitle}</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onCreateCategory(slug, enName, mrName);
          setSlug('');
          setEnName('');
          setMrName('');
        }}
        style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
      >
        <input
          className="ks-input"
          style={{ maxWidth: '180px' }}
          required
          placeholder={t.admin.categorySlugPlaceholder}
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
        />
        <input
          className="ks-input"
          style={{ maxWidth: '200px' }}
          required
          placeholder={t.admin.categoryEnPlaceholder}
          value={enName}
          onChange={(e) => setEnName(e.target.value)}
        />
        <input
          className="ks-input"
          style={{ maxWidth: '200px' }}
          placeholder={t.admin.categoryMrPlaceholder}
          value={mrName}
          onChange={(e) => setMrName(e.target.value)}
        />
        <button type="submit" className="ks-btn ks-btn-primary">
          {t.admin.createCategory}
        </button>
      </form>

      {categories.length === 0 ? (
        <EmptyState message={t.home.noCategories} />
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {categories.map((cat) => (
            <div
              key={cat.id}
              style={{
                padding: '12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <strong style={{ color: 'var(--ks-navy)' }}>{cat.displayName}</strong>
                <button
                  type="button"
                  className="ks-btn ks-btn-outline"
                  style={{ minHeight: '40px' }}
                  onClick={() => onToggleCategory(cat.id, !cat.isActive)}
                >
                  {cat.isActive ? t.admin.retireCategory : t.admin.activateCategory}
                </button>
              </div>
              {cat.needsNativeReview && (
                <div style={{ fontSize: '12px', color: '#B45309', marginTop: '4px' }}>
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
      )}
    </div>
  );
}

export function AdminAuditLogsSection({
  logs,
  entityFilter,
  onEntityFilterChange,
}: {
  logs: AdminAuditRow[];
  entityFilter: string;
  onEntityFilterChange: (entity: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ margin: 0, color: 'var(--ks-navy)' }}>
          {t.admin.auditLogsTitle} ({logs.length})
        </h2>
        <select
          className="ks-input"
          style={{ width: 'auto', minHeight: '42px' }}
          value={entityFilter}
          onChange={(e) => onEntityFilterChange(e.target.value)}
        >
          <option value="">{t.admin.allEntities}</option>
          {['business', 'job', 'application', 'user', 'village', 'category', 'report'].map(
            (ent) => (
              <option key={ent} value={ent}>
                {ent}
              </option>
            ),
          )}
        </select>
      </div>
      {logs.length === 0 ? (
        <EmptyState message={t.admin.noItems} />
      ) : (
        <div style={{ display: 'grid', gap: '8px' }}>
          {logs.map((log) => (
            <div
              key={log.id}
              style={{
                padding: '10px 12px',
                border: '1px solid var(--ks-border)',
                borderRadius: '10px',
                fontSize: '13.5px',
              }}
            >
              <strong style={{ color: 'var(--ks-navy)' }}>{log.action}</strong> — {log.entityType} (
              {log.actorRole}) • {new Date(log.createdAt).toLocaleString('en-IN')}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
