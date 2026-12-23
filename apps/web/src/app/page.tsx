'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { ApiCategoryItem, apiFetch } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState<ApiCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPlaceholderArea, setIsPlaceholderArea] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiFetch<ApiCategoryItem[]>(`/categories?locale=${locale}`, { locale }),
      apiFetch<{ isPlaceholder: boolean }>('/service-area/config', { locale }).catch(() => ({
        isPlaceholder: false,
      })),
    ])
      .then(([cats, area]) => {
        if (!active) return;
        setCategories(cats);
        setIsPlaceholderArea(area.isPlaceholder);
      })
      .catch(() => {
        if (!active) return;
        setCategories([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [locale]);

  return (
    <div>
      {/* Hero section matching Visual UI reference Screen 1 */}
      <section
        style={{
          background: 'linear-gradient(135deg, #17324D 0%, #23496D 100%)',
          color: '#FFFFFF',
          padding: '44px 0',
        }}
      >
        <div className="ks-container">
          <p style={{ margin: '0 0 8px', color: 'var(--ks-pale-yellow)', fontSize: '14px' }}>
            {t.common.tagline}
          </p>
          <h1 style={{ margin: '0 0 10px', fontSize: '32px', lineHeight: 1.25 }}>
            {t.home.heroTitle}
          </h1>
          <p style={{ margin: '0 0 24px', color: '#E2E8F0', fontSize: '16px' }}>
            {t.home.heroSubtitle}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              router.push(
                `/jobs${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`,
              );
            }}
            style={{
              display: 'flex',
              gap: '10px',
              maxWidth: '680px',
              flexWrap: 'wrap',
              background: '#FFFFFF',
              padding: '8px',
              borderRadius: '12px',
            }}
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              className="ks-input"
              style={{ flex: 1, minWidth: '220px', border: 'none' }}
            />
            <button type="submit" className="ks-btn ks-btn-primary">
              {t.common.search}
            </button>
          </form>
        </div>
      </section>

      <div className="ks-container" style={{ padding: '28px 16px' }}>
        {isPlaceholderArea && (
          <div className="ks-badge-warn" style={{ marginBottom: '20px' }}>
            {t.common.placeholderDataBanner}
          </div>
        )}

        {/* Dynamic Backend Categories */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--ks-navy)' }}>
            {t.home.popularCategories}
          </h2>
          <span style={{ fontSize: '14px', color: 'var(--ks-navy)', fontWeight: 600 }}>
            {t.common.yeolaNotice}
          </span>
        </div>

        {loading ? (
          <p>{t.common.loading}</p>
        ) : categories.length === 0 ? (
          <div className="ks-card">{t.home.noCategories}</div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: '16px',
              marginBottom: '28px',
            }}
          >
            {categories
              .flatMap((cat) => [cat, ...cat.children])
              .map((item) => (
                <Link
                  key={item.id}
                  href={`/jobs?categoryId=${item.id}`}
                  className="ks-card"
                  style={{ display: 'grid', gap: '6px' }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--ks-navy)', fontSize: '16px' }}>
                    {item.displayName}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>{item.slug}</div>
                </Link>
              ))}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '16px',
          }}
        >
          <div className="ks-card">
            <h3 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.home.workerCardTitle}</h3>
            <p style={{ color: 'var(--ks-text-muted)', lineHeight: 1.5 }}>
              {t.home.workerCardBody}
            </p>
            <Link href="/register" className="ks-btn ks-btn-primary">
              {t.auth.roleWorker}
            </Link>
          </div>

          <div className="ks-card">
            <h3 style={{ marginTop: 0, color: 'var(--ks-navy)' }}>{t.home.ownerCardTitle}</h3>
            <p style={{ color: 'var(--ks-text-muted)', lineHeight: 1.5 }}>{t.home.ownerCardBody}</p>
            <Link href="/register?role=BUSINESS_OWNER" className="ks-btn ks-btn-navy">
              {t.auth.roleOwner}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
