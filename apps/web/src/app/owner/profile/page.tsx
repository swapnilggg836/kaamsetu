'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { OwnerAuthGuard, OwnerVerificationPill, useOwnerBusinesses } from '@/components/OwnerShell';
import { ErrorState, LoadingState } from '@/components/ScreenState';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

function OwnerProfileContent() {
  const { locale, t } = useI18n();
  const {
    token,
    businesses,
    activeBiz,
    selectedBizId,
    setSelectedBizId,
    loading: bizLoading,
    error: bizError,
    reloadBusinesses,
  } = useOwnerBusinesses();

  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [refError, setRefError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [primaryCategoryId, setPrimaryCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [villageId, setVillageId] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [appealReason, setAppealReason] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadRefs = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setRefError(t.offline.offlineBanner);
      setLoadingRefs(false);
      return;
    }
    setLoadingRefs(true);
    setRefError(null);
    try {
      const [cats, vs] = await Promise.all([
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        apiFetch<ApiVillageItem[]>('/service-area/villages', { locale }),
      ]);
      setCategories(cats);
      setVillages(vs);
      if (cats[0]) setPrimaryCategoryId((prev) => prev || cats[0].id);
      if (vs[0]) setVillageId((prev) => prev || vs[0].id);
    } catch (err) {
      setRefError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoadingRefs(false);
    }
  }, [locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    if (!activeBiz) return;
    setName(activeBiz.name);
    setBusinessType(activeBiz.businessType);
    setPrimaryCategoryId(activeBiz.primaryCategoryId);
    setDescription(activeBiz.description ?? '');
    setContactPhone(activeBiz.contactPhone ?? '');
    setGstNumber(activeBiz.gstNumber ?? '');
    if (activeBiz.locations[0]) {
      setVillageId(activeBiz.locations[0].villageId);
      setAddressLine(activeBiz.locations[0].addressLine ?? '');
    }
  }, [activeBiz]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveError(t.offline.offlineBanner);
      return;
    }
    setSaving(true);
    setSaveError(null);
    setStatusMsg(null);
    try {
      if (activeBiz) {
        await apiFetch(`/businesses/${activeBiz.id}`, {
          method: 'PATCH',
          token,
          locale,
          body: JSON.stringify({
            name,
            businessType,
            primaryCategoryId,
            description: description.trim() || undefined,
            contactPhone: contactPhone.trim() || null,
            gstNumber: gstNumber.trim() || null,
          }),
        });
        setStatusMsg(t.business.shopSavedSuccess);
      } else {
        await apiFetch('/businesses', {
          method: 'POST',
          token,
          locale,
          body: JSON.stringify({
            name,
            businessType,
            primaryCategoryId,
            description: description.trim() || undefined,
            contactPhone: contactPhone.trim() || undefined,
            gstNumber: gstNumber.trim() || undefined,
            primaryLocation: {
              branchName: 'Main Shop',
              villageId,
              addressLine,
            },
          }),
        });
        setStatusMsg(t.dashboard.businessCreatedSuccess);
      }
      await reloadBusinesses();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitVerification = async () => {
    if (!token || !activeBiz) return;
    setSaving(true);
    setSaveError(null);
    try {
      await apiFetch(`/businesses/${activeBiz.id}/verification`, {
        method: 'POST',
        token,
        locale,
      });
      setStatusMsg(t.business.verificationSubmittedSuccess);
      await reloadBusinesses();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const handleAppeal = async () => {
    if (!token || !activeBiz || appealReason.trim().length < 10) return;
    setSaving(true);
    setSaveError(null);
    try {
      await apiFetch(`/businesses/${activeBiz.id}/appeal`, {
        method: 'POST',
        token,
        locale,
        body: JSON.stringify({ reason: appealReason }),
      });
      setAppealReason('');
      setStatusMsg(t.business.verificationSubmittedSuccess);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    } finally {
      setSaving(false);
    }
  };

  if (bizLoading || loadingRefs) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '780px' }}>
        <LoadingState />
      </div>
    );
  }

  if (bizError) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '780px' }}>
        <ErrorState message={bizError} onRetry={() => void reloadBusinesses()} />
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="20px" paddingBottom="18px">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'grid', gap: '6px' }}>
            <h1 style={{ margin: 0, fontSize: '22px' }}>
              {activeBiz ? t.business.editShopDetails : t.business.registerTitle}
            </h1>
            {activeBiz && <OwnerVerificationPill status={activeBiz.verificationStatus} />}
          </div>
          <Link href="/owner" className="ks-btn ks-btn-outline" style={{ minHeight: '42px' }}>
            ← {t.nav.ownerDashboard}
          </Link>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '780px', display: 'grid', gap: '16px' }}>
        {refError && <ErrorState message={refError} onRetry={() => void loadRefs()} />}

        {businesses.length > 1 && (
          <div
            className="ks-card"
            style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
          >
            <strong style={{ color: 'var(--ks-navy)' }}>{t.business.selectShopLabel}:</strong>
            {businesses.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`ks-btn ${selectedBizId === b.id ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                style={{ minHeight: '40px' }}
                onClick={() => setSelectedBizId(b.id)}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}

        {activeBiz && (
          <div className="ks-card" style={{ display: 'grid', gap: '10px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <strong style={{ color: 'var(--ks-navy)' }}>
                {t.business.verificationStatusLabel}:
              </strong>
              <OwnerVerificationPill status={activeBiz.verificationStatus} />
            </div>

            {activeBiz.verificationStatus === 'VERIFIED' && (
              <div style={{ color: 'var(--ks-success)', fontSize: '13.5px', fontWeight: 600 }}>
                {t.business.verifiedBadge}
              </div>
            )}
            {activeBiz.verificationStatus === 'PENDING' && (
              <div className="ks-badge-warn">{t.business.pendingBadge}</div>
            )}
            {(activeBiz.verificationStatus === 'REJECTED' ||
              activeBiz.verificationStatus === 'SUSPENDED') && (
              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                  background: 'var(--ks-error-bg)',
                  padding: '12px',
                  borderRadius: '12px',
                }}
              >
                <div style={{ color: 'var(--ks-error)', fontWeight: 700, fontSize: '13.5px' }}>
                  {activeBiz.rejectionReason ??
                    activeBiz.correctionNotes ??
                    t.business.rejectedBadge}
                </div>
                {activeBiz.verificationStatus === 'REJECTED' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSubmitVerification()}
                    className="ks-btn ks-btn-primary"
                  >
                    {t.business.submitForVerification}
                  </button>
                )}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    className="ks-input"
                    style={{ flex: '1 1 220px' }}
                    placeholder={t.reports.submitAppeal}
                    value={appealReason}
                    onChange={(e) => setAppealReason(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={saving || appealReason.trim().length < 10}
                    onClick={() => void handleAppeal()}
                    className="ks-btn ks-btn-outline"
                  >
                    {t.reports.submitAppeal}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            style={{
              background: 'var(--ks-success-bg)',
              color: 'var(--ks-success)',
              padding: '12px 14px',
              borderRadius: '12px',
              fontWeight: 700,
            }}
          >
            {statusMsg}
          </div>
        )}

        {saveError && <ErrorState message={saveError} />}

        <form
          onSubmit={(e) => void handleSaveShop(e)}
          className="ks-card"
          style={{ display: 'grid', gap: '14px' }}
        >
          <div>
            <label
              style={{
                display: 'block',
                marginBottom: '6px',
                fontWeight: 700,
                color: 'var(--ks-navy)',
              }}
            >
              {t.business.businessName} *
            </label>
            <input
              className="ks-input"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 700,
                  color: 'var(--ks-navy)',
                }}
              >
                {t.business.businessType} *
              </label>
              <input
                className="ks-input"
                required
                minLength={2}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 700,
                  color: 'var(--ks-navy)',
                }}
              >
                {t.business.primaryCategory}
              </label>
              <select
                className="ks-input"
                value={primaryCategoryId}
                onChange={(e) => setPrimaryCategoryId(e.target.value)}
              >
                {categories
                  .flatMap((c) => [c, ...c.children])
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {!activeBiz && (
            <>
              <div>
                <label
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

              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '6px',
                    fontWeight: 700,
                    color: 'var(--ks-navy)',
                  }}
                >
                  {t.business.addressLine} *
                </label>
                <input
                  className="ks-input"
                  required
                  minLength={4}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                />
              </div>
            </>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 700,
                  color: 'var(--ks-navy)',
                }}
              >
                {t.business.contactPhoneOptional}
              </label>
              <input
                className="ks-input"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 700,
                  color: 'var(--ks-navy)',
                }}
              >
                {t.business.gstOptional}
              </label>
              <input
                className="ks-input"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                marginBottom: '6px',
                fontWeight: 700,
                color: 'var(--ks-navy)',
              }}
            >
              {t.business.shopDescriptionLabel}
            </label>
            <textarea
              className="ks-input"
              style={{ minHeight: '84px' }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="ks-btn ks-btn-primary"
            style={{ width: '100%', minHeight: '50px', fontSize: '16px', fontWeight: 700 }}
          >
            {saving
              ? t.common.loading
              : activeBiz
                ? t.common.save
                : t.business.submitForVerification}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function OwnerProfilePage() {
  return (
    <OwnerAuthGuard>
      <OwnerProfileContent />
    </OwnerAuthGuard>
  );
}
