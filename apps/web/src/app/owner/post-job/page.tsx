'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PaymentType, WorkMode } from '@kaamsetu/shared';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { OwnerAuthGuard, useOwnerBusinesses } from '@/components/OwnerShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

interface ManagedJobDetail {
  id: string;
  title: string;
  description: string;
  workerCount: number;
  acceptedCount: number;
  paymentType: PaymentType;
  rateAmount: number;
  paymentUnit: string;
  workMode: WorkMode;
  shiftDetails: string | null;
  village: { id: string };
  category: { id: string };
  subcategory: { id: string } | null;
}

function OwnerPostEditJobContent() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const {
    token,
    activeBiz,
    selectedBizId,
    loading: bizLoading,
    error: bizError,
    reloadBusinesses,
  } = useOwnerBusinesses();

  const [editJobId, setEditJobId] = useState<string | null>(null);
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [loadingForm, setLoadingForm] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [villageId, setVillageId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>(PaymentType.PER_PIECE);
  const [rateAmount, setRateAmount] = useState('150');
  const [paymentUnit, setPaymentUnit] = useState('per 100 sarees');
  const [workerCount, setWorkerCount] = useState('2');
  const [workMode, setWorkMode] = useState<WorkMode>(WorkMode.ONSITE);
  const [shiftDetails, setShiftDetails] = useState('09:00 - 18:00');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const id = qs.get('edit');
      if (id) setEditJobId(id);
    }
  }, []);

  const loadRefsAndJob = useCallback(async () => {
    if (!token) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadError(t.offline.offlineBanner);
      setLoadingForm(false);
      return;
    }
    setLoadingForm(true);
    setLoadError(null);
    try {
      const [cats, vs] = await Promise.all([
        apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        apiFetch<ApiVillageItem[]>('/service-area/villages', { locale }),
      ]);
      setCategories(cats);
      setVillages(vs);

      if (editJobId) {
        const job = await apiFetch<ManagedJobDetail>(`/jobs/${editJobId}/manage?locale=${locale}`, {
          token,
          locale,
        });
        setTitle(job.title);
        setDescription(job.description);
        setCategoryId(job.category.id);
        setSubcategoryId(job.subcategory?.id ?? '');
        setVillageId(job.village.id);
        setPaymentType(job.paymentType);
        setRateAmount(String(job.rateAmount));
        setPaymentUnit(job.paymentUnit);
        setWorkerCount(String(job.workerCount));
        setWorkMode(job.workMode);
        setShiftDetails(job.shiftDetails ?? '');
      } else {
        if (cats[0]) {
          setCategoryId((prev) => prev || cats[0].id);
          if (cats[0].children[0]) setSubcategoryId((prev) => prev || cats[0].children[0].id);
        }
        const defaultVillage = activeBiz?.locations[0]?.villageId ?? vs[0]?.id ?? '';
        setVillageId((prev) => prev || defaultVillage);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoadingForm(false);
    }
  }, [
    token,
    locale,
    editJobId,
    activeBiz?.locations,
    t.errors.INTERNAL_ERROR,
    t.offline.offlineBanner,
  ]);

  useEffect(() => {
    if (!bizLoading && token) {
      void loadRefsAndJob();
    }
  }, [bizLoading, token, loadRefsAndJob]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBiz) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveError(t.offline.offlineBanner);
      return;
    }

    const locId = activeBiz.locations[0]?.id;
    if (!editJobId && !locId) {
      setSaveError(t.errors.VALIDATION_ERROR);
      return;
    }

    setSaveError(null);
    setSaveMsg(null);
    setSaving(true);
    try {
      if (editJobId) {
        await apiFetch(`/jobs/${editJobId}`, {
          method: 'PATCH',
          token,
          locale,
          body: JSON.stringify({
            categoryId,
            subcategoryId: subcategoryId || null,
            villageId,
            title,
            description,
            workerCount: Number(workerCount),
            paymentType,
            rateAmount: Number(rateAmount),
            paymentUnit,
            workMode,
            shiftDetails: shiftDetails.trim() || null,
          }),
        });
        setSaveMsg(t.jobs.jobUpdatedSuccess);
      } else {
        await apiFetch(`/businesses/${selectedBizId}/jobs`, {
          method: 'POST',
          token,
          locale,
          body: JSON.stringify({
            businessLocationId: locId,
            categoryId,
            subcategoryId: subcategoryId || null,
            villageId,
            title,
            description,
            workerCount: Number(workerCount),
            paymentType,
            rateAmount: Number(rateAmount),
            paymentUnit,
            workMode,
            shiftDetails: shiftDetails.trim() || undefined,
            contactModes: ['PHONE', 'WHATSAPP'],
            publishNow: true,
          }),
        });
        setSaveMsg(t.dashboard.jobPostedSuccess);
        setTimeout(() => router.push('/owner/jobs'), 700);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.BUSINESS_NOT_VERIFIED);
    } finally {
      setSaving(false);
    }
  };

  if (bizLoading || loadingForm) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '760px' }}>
        <LoadingState />
      </div>
    );
  }

  if (bizError) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '760px' }}>
        <ErrorState message={bizError} onRetry={() => void reloadBusinesses()} />
      </div>
    );
  }

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const subCategories = selectedCategory?.children ?? [];
  const isVerified = activeBiz?.verificationStatus === 'VERIFIED';

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="20px" paddingBottom="18px">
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
            {editJobId ? t.jobs.editJobTitle : t.business.postNewJob}
          </h1>
          <Link href="/owner/jobs" className="ks-btn ks-btn-outline" style={{ minHeight: '42px' }}>
            ← {t.nav.myJobs}
          </Link>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ maxWidth: '780px', display: 'grid', gap: '16px' }}>
        {loadError && <ErrorState message={loadError} onRetry={() => void loadRefsAndJob()} />}

        {!activeBiz ? (
          <EmptyState
            message={t.business.noBusinessesYet}
            ctaLabel={t.business.registerShopCta}
            ctaHref="/owner/profile"
          />
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="ks-card"
            style={{ display: 'grid', gap: '14px' }}
          >
            {!isVerified && !editJobId && (
              <div className="ks-badge-warn">
                {t.business.pendingBadge}{' '}
                <Link
                  href="/owner/profile"
                  style={{ fontWeight: 700, textDecoration: 'underline' }}
                >
                  {t.nav.businessProfile}
                </Link>
              </div>
            )}

            {saveMsg && (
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
                {saveMsg}
              </div>
            )}

            {saveError && <ErrorState message={saveError} />}

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: '6px',
                  fontWeight: 700,
                  color: 'var(--ks-navy)',
                }}
              >
                {t.jobs.jobTitleLabel} *
              </label>
              <input
                className="ks-input"
                required
                minLength={3}
                placeholder={t.jobs.jobTitleLabel}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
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
                  {t.business.primaryCategory}
                </label>
                <select
                  className="ks-input"
                  value={categoryId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCategoryId(nextId);
                    const cat = categories.find((c) => c.id === nextId);
                    setSubcategoryId(cat?.children[0]?.id ?? '');
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              </div>

              {subCategories.length > 0 && (
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: '6px',
                      fontWeight: 700,
                      color: 'var(--ks-navy)',
                    }}
                  >
                    {t.nav.categories}
                  </label>
                  <select
                    className="ks-input"
                    value={subcategoryId}
                    onChange={(e) => setSubcategoryId(e.target.value)}
                  >
                    <option value="">{t.jobs.filterAll}</option>
                    {subCategories.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
                  {t.worker.selectVillage}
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
                  {t.jobs.workModeLabel}
                </label>
                <select
                  className="ks-input"
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                >
                  <option value={WorkMode.ONSITE}>{t.jobs.onsite}</option>
                  <option value={WorkMode.REMOTE}>{t.jobs.remote}</option>
                  <option value={WorkMode.HYBRID}>{t.jobs.hybrid}</option>
                </select>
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
                {t.jobs.paymentTypeLabel}
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  [PaymentType.PER_PIECE, t.jobs.perPiece],
                  [PaymentType.DAILY, t.jobs.daily],
                  [PaymentType.MONTHLY, t.jobs.monthly],
                  [PaymentType.HOURLY, t.jobs.hourly],
                  [PaymentType.FIXED, t.jobs.fixed],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`ks-btn ${paymentType === val ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                    style={{ minHeight: '42px' }}
                    onClick={() => setPaymentType(val as PaymentType)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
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
                  {t.jobs.rateAmountLabel} *
                </label>
                <input
                  className="ks-input"
                  type="number"
                  min="1"
                  required
                  value={rateAmount}
                  onChange={(e) => setRateAmount(e.target.value)}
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
                  {t.jobs.paymentUnitLabel} *
                </label>
                <input
                  className="ks-input"
                  required
                  value={paymentUnit}
                  onChange={(e) => setPaymentUnit(e.target.value)}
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
                  {t.jobs.workerCountLabel} *
                </label>
                <input
                  className="ks-input"
                  type="number"
                  min="1"
                  max="500"
                  required
                  value={workerCount}
                  onChange={(e) => setWorkerCount(e.target.value)}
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
                {t.jobs.shiftDetailsLabel}
              </label>
              <input
                className="ks-input"
                value={shiftDetails}
                onChange={(e) => setShiftDetails(e.target.value)}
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
                {t.jobs.jobDescriptionLabel} *
              </label>
              <textarea
                className="ks-input"
                style={{ minHeight: '104px' }}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="ks-btn ks-btn-primary"
              style={{ width: '100%', minHeight: '52px', fontSize: '16px', fontWeight: 800 }}
              disabled={saving || (!isVerified && !editJobId)}
            >
              {saving ? t.common.loading : editJobId ? t.jobs.saveJobChanges : t.jobs.publishJob}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function OwnerPostEditJobPage() {
  return (
    <OwnerAuthGuard>
      <OwnerPostEditJobContent />
    </OwnerAuthGuard>
  );
}
