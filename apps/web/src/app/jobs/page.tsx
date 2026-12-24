'use client';

import { useCallback, useEffect, useState } from 'react';
import { PaymentType, UserRole, WorkMode } from '@kaamsetu/shared';
import { useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { JobCard, JobCardData } from '@/components/JobCard';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { ApiCategoryItem, ApiVillageItem, apiFetch } from '@/lib/api';

interface SearchResponse {
  items: JobCardData[];
  total: number;
  nearbySuggestions: JobCardData[];
}

type DateWindow = '' | '24h' | '7d' | '30d';

function getPostedAfterIso(windowKey: DateWindow): string | undefined {
  if (!windowKey) return undefined;
  const hours = windowKey === '24h' ? 24 : windowKey === '7d' ? 24 * 7 : 24 * 30;
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export default function JobsSearchPage() {
  const { locale, t } = useI18n();
  const { token, user } = useAuth();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [villageId, setVillageId] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [paymentType, setPaymentType] = useState('');
  const [dateWindow, setDateWindow] = useState<DateWindow>('');
  const [showFilters, setShowFilters] = useState(true);

  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [villages, setVillages] = useState<ApiVillageItem[]>([]);
  const [results, setResults] = useState<SearchResponse>({
    items: [],
    total: 0,
    nearbySuggestions: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const initialQ = params.get('q');
      const initialCat = params.get('categoryId');
      if (initialQ) setQ(initialQ);
      if (initialCat) setCategoryId(initialCat);
    }
  }, []);

  useEffect(() => {
    apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale })
      .then(setCategories)
      .catch(() => setCategories([]));
    apiFetch<ApiVillageItem[]>('/service-area/villages', { locale })
      .then(setVillages)
      .catch(() => setVillages([]));
  }, [locale]);

  const runSearch = useCallback(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ locale });
    if (q.trim()) params.set('q', q.trim());
    if (categoryId) params.set('categoryId', categoryId);
    if (villageId) params.set('villageId', villageId);
    if (workMode) params.set('workMode', workMode);
    if (paymentType) params.set('paymentType', paymentType);
    const postedAfter = getPostedAfterIso(dateWindow);
    if (postedAfter) params.set('postedAfter', postedAfter);

    apiFetch<SearchResponse>(`/jobs/search?${params.toString()}`, { locale })
      .then(setResults)
      .catch((err) => {
        setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
      })
      .finally(() => setLoading(false));
  }, [
    locale,
    q,
    categoryId,
    villageId,
    workMode,
    paymentType,
    dateWindow,
    t.errors.INTERNAL_ERROR,
    t.offline.offlineBanner,
  ]);

  useEffect(() => {
    if (!token || user?.role !== UserRole.WORKER) {
      setSavedIds([]);
      return;
    }
    apiFetch<Array<{ id: string }>>(`/me/saved-jobs?locale=${locale}`, { token, locale })
      .then((list) => setSavedIds(list.map((j) => j.id)))
      .catch(() => undefined);
  }, [token, user?.role, locale]);

  const toggleSave = async (jobId: string) => {
    if (!token || user?.role !== UserRole.WORKER) return;
    const isSaved = savedIds.includes(jobId);
    try {
      await apiFetch(`/me/saved-jobs/${jobId}`, {
        method: isSaved ? 'DELETE' : 'POST',
        token,
        locale,
      });
      setSavedIds((prev) => (isSaved ? prev.filter((id) => id !== jobId) : [...prev, jobId]));
    } catch {
      // ignore transient toggle failure
    }
  };

  useEffect(() => {
    const timer = setTimeout(runSearch, 180);
    return () => clearTimeout(timer);
  }, [runSearch]);

  const flatCategories = categories.flatMap((c) => [c, ...c.children]);

  return (
    <div style={{ display: 'grid', gap: '20px', paddingBottom: '28px' }}>
      {/* Navy Top Search Bar Header with Yellow Wave Curve (Screen 4 showcase style) */}
      <NavyWaveHeader paddingTop="20px" paddingBottom="18px">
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
            <h1 style={{ margin: 0, fontSize: '22px' }}>{t.jobs.searchTitle}</h1>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="ks-btn ks-btn-outline"
              style={{ minHeight: '42px', padding: '8px 14px', fontSize: '14px' }}
            >
              {t.jobs.filtersLabel} {showFilters ? '▲' : '▼'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            style={{
              display: 'flex',
              gap: '8px',
              background: '#FFFFFF',
              padding: '6px',
              borderRadius: '14px',
            }}
          >
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              aria-label={t.jobs.searchTitle}
              className="ks-input"
              style={{ border: 'none', minHeight: '44px', flex: 1 }}
            />
            <button type="submit" className="ks-btn ks-btn-primary" style={{ minHeight: '44px' }}>
              {t.common.search}
            </button>
          </form>

          {/* Dynamic Category Filter Chips */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            <button
              type="button"
              onClick={() => setCategoryId('')}
              className="ks-btn"
              style={{
                minHeight: '40px',
                padding: '6px 14px',
                fontSize: '13px',
                whiteSpace: 'nowrap',
                background: categoryId === '' ? 'var(--ks-yellow)' : '#23496D',
                color: categoryId === '' ? 'var(--ks-navy)' : '#FFFFFF',
                borderColor: 'transparent',
              }}
            >
              {t.jobs.filterAll}
            </button>
            {flatCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className="ks-btn"
                style={{
                  minHeight: '40px',
                  padding: '6px 14px',
                  fontSize: '13px',
                  whiteSpace: 'nowrap',
                  background: categoryId === cat.id ? 'var(--ks-yellow)' : '#23496D',
                  color: categoryId === cat.id ? 'var(--ks-navy)' : '#FFFFFF',
                  borderColor: 'transparent',
                }}
              >
                {cat.displayName}
              </button>
            ))}
          </div>
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '18px' }}>
        {showFilters && (
          <div
            className="ks-card"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: '10px',
              alignItems: 'center',
            }}
          >
            <select
              aria-label={t.worker.selectVillage}
              value={villageId}
              onChange={(e) => setVillageId(e.target.value)}
              className="ks-input"
            >
              <option value="">{t.worker.selectVillage}</option>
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

            <select
              aria-label={t.jobs.workModeLabel}
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="ks-input"
            >
              <option value="">
                {t.jobs.workModeLabel}: {t.jobs.filterAll}
              </option>
              <option value={WorkMode.ONSITE}>{t.jobs.onsite}</option>
              <option value={WorkMode.REMOTE}>{t.jobs.remote}</option>
              <option value={WorkMode.HYBRID}>{t.jobs.hybrid}</option>
            </select>

            <select
              aria-label={t.jobs.paymentTypeLabel}
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value)}
              className="ks-input"
            >
              <option value="">
                {t.jobs.paymentTypeLabel}: {t.jobs.filterAll}
              </option>
              <option value={PaymentType.PER_PIECE}>{t.jobs.perPiece}</option>
              <option value={PaymentType.DAILY}>{t.jobs.daily}</option>
              <option value={PaymentType.MONTHLY}>{t.jobs.monthly}</option>
              <option value={PaymentType.HOURLY}>{t.jobs.hourly}</option>
              <option value={PaymentType.FIXED}>{t.jobs.fixed}</option>
            </select>

            <select
              aria-label={t.jobs.dateFilterLabel}
              value={dateWindow}
              onChange={(e) => setDateWindow(e.target.value as DateWindow)}
              className="ks-input"
            >
              <option value="">
                {t.jobs.dateFilterLabel}: {t.jobs.dateAny}
              </option>
              <option value="24h">{t.jobs.date24h}</option>
              <option value="7d">{t.jobs.date7d}</option>
              <option value="30d">{t.jobs.date30d}</option>
            </select>

            <button
              type="button"
              className="ks-btn ks-btn-outline"
              onClick={() => {
                setQ('');
                setCategoryId('');
                setVillageId('');
                setWorkMode('');
                setPaymentType('');
                setDateWindow('');
              }}
            >
              {t.jobs.resetFilters}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '18px', color: 'var(--ks-navy)' }}>
            {t.jobs.searchResultsCount} ({results.total})
          </h2>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={runSearch} />
        ) : results.items.length === 0 ? (
          <div style={{ display: 'grid', gap: '16px' }}>
            <EmptyState message={t.jobs.noResults} />
            {results.nearbySuggestions.length > 0 && (
              <>
                <h3 style={{ margin: 0, color: 'var(--ks-navy)' }}>{t.jobs.nearbySuggestions}</h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {results.nearbySuggestions.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      rightAction={
                        user?.role === UserRole.WORKER ? (
                          <button
                            type="button"
                            onClick={() => void toggleSave(job.id)}
                            className="ks-btn ks-btn-outline"
                            style={{ minHeight: '34px', padding: '4px 10px', fontSize: '12px' }}
                          >
                            {savedIds.includes(job.id)
                              ? `★ ${t.dashboard.unsaveJobBtn}`
                              : `☆ ${t.dashboard.saveJobBtn}`}
                          </button>
                        ) : undefined
                      }
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '14px',
            }}
          >
            {results.items.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                rightAction={
                  user?.role === UserRole.WORKER ? (
                    <button
                      type="button"
                      onClick={() => void toggleSave(job.id)}
                      className="ks-btn ks-btn-outline"
                      style={{ minHeight: '34px', padding: '4px 10px', fontSize: '12px' }}
                    >
                      {savedIds.includes(job.id)
                        ? `★ ${t.dashboard.unsaveJobBtn}`
                        : `☆ ${t.dashboard.saveJobBtn}`}
                    </button>
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
