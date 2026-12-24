'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from './AuthProvider';
import { useI18n } from './I18nProvider';
import { LoadingState } from './ScreenState';
import { apiFetch } from '@/lib/api';

export interface OwnerBusinessItem {
  id: string;
  name: string;
  businessType: string;
  primaryCategoryId: string;
  description?: string | null;
  gstNumber?: string | null;
  contactPhone?: string | null;
  contactWhatsapp?: string | null;
  photoKey?: string | null;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';
  rejectionReason: string | null;
  correctionNotes: string | null;
  locations: Array<{
    id: string;
    branchName: string;
    isPrimary?: boolean;
    villageId: string;
    addressLine?: string;
    landmark?: string | null;
    pincode?: string | null;
    verificationStatus: string;
    village?: {
      id: string;
      canonicalName: string;
      marathiName: string | null;
      hindiName: string | null;
    };
  }>;
  _count?: { jobs: number };
}

export function useOwnerBusinesses() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();
  const [businesses, setBusinesses] = useState<OwnerBusinessItem[]>([]);
  const [selectedBizId, setSelectedBizIdState] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setSelectedBizId = useCallback((id: string) => {
    setSelectedBizIdState(id);
    if (typeof window !== 'undefined' && id) {
      window.sessionStorage.setItem('kaamsetu_owner_biz_id', id);
    }
  }, []);

  const reloadBusinesses = useCallback(async () => {
    if (!token || !user || user.role !== UserRole.BUSINESS_OWNER) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<OwnerBusinessItem[]>('/businesses/mine', { token, locale });
      const safeList = Array.isArray(list) ? list : [];
      setBusinesses(safeList);
      if (safeList.length > 0) {
        const stored =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem('kaamsetu_owner_biz_id')
            : null;
        const match = safeList.find((b) => b.id === stored) ?? safeList[0];
        setSelectedBizIdState(match.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user?.role === UserRole.BUSINESS_OWNER) {
      void reloadBusinesses();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, reloadBusinesses]);

  const activeBiz = businesses.find((b) => b.id === selectedBizId) ?? businesses[0] ?? null;

  return {
    token,
    user,
    authLoading,
    businesses,
    activeBiz,
    selectedBizId: activeBiz?.id ?? '',
    setSelectedBizId,
    loading,
    error,
    reloadBusinesses,
  };
}

export function OwnerVerificationPill({ status }: { status: string }) {
  const { t } = useI18n();
  if (status === 'VERIFIED') {
    return (
      <span
        className="ks-pill"
        style={{ background: 'var(--ks-success-bg)', color: 'var(--ks-success)' }}
      >
        ✓ {t.business.verifiedShort}
      </span>
    );
  }
  if (status === 'PENDING') {
    return (
      <span className="ks-pill" style={{ background: 'var(--ks-pale-yellow)', color: '#92400E' }}>
        {t.business.pendingShort}
      </span>
    );
  }
  return (
    <span className="ks-pill" style={{ background: '#FEE2E2', color: 'var(--ks-error)' }}>
      {status === 'SUSPENDED' ? t.business.suspendedBadge : t.business.rejectedBadge}
    </span>
  );
}

export function OwnerAuthGuard({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { token, user, loading } = useAuth();

  if (loading) {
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
          <Link href="/login" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== UserRole.BUSINESS_OWNER) {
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

  return <>{children}</>;
}
