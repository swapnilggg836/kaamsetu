'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ADMIN_ROLES, Locale, UserRole } from '@kaamsetu/shared';
import { AdminTabKey, dispatchAdminTab } from '@/lib/admin-nav';
import { useAuth } from './AuthProvider';
import { BrandMark } from './BrandMark';
import { SUPPORTED_LOCALES, useI18n } from './I18nProvider';

const LOCALE_LABELS: Record<Locale, string> = {
  mr: 'मराठी',
  hi: 'हिन्दी',
  en: 'English',
};

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { locale, setLocale, t } = useI18n();
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdmin = Boolean(user && (ADMIN_ROLES as readonly string[]).includes(user.role));
  const isOwner = Boolean(user && user.role === UserRole.BUSINESS_OWNER);
  const isWorker = Boolean(user && user.role === UserRole.WORKER);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    router.push('/');
  };

  const navLinkStyle = (href: string) => {
    const active = pathname === href;
    return {
      padding: '8px 10px',
      borderRadius: '10px',
      fontSize: '13.5px',
      fontWeight: active ? 700 : 600,
      color: active ? 'var(--ks-navy)' : 'var(--ks-text)',
      background: active ? 'var(--ks-pale-yellow)' : 'transparent',
      whiteSpace: 'nowrap' as const,
      minHeight: '40px',
      display: 'inline-flex',
      alignItems: 'center',
    };
  };

  const visitorLinks = [
    { href: '/', label: t.common.home },
    { href: '/jobs', label: t.nav.findWork },
    { href: '/about', label: t.nav.about },
    { href: '/how-it-works', label: t.nav.howItWorks },
    { href: '/contact', label: t.nav.contact },
    { href: '/help', label: t.nav.help },
  ];

  const workerLinks = [
    { href: '/worker', label: t.nav.workerDashboard },
    { href: '/jobs', label: t.nav.findWork },
    { href: '/applications', label: t.nav.myApplications },
    { href: '/saved-jobs', label: t.nav.savedJobs },
    { href: '/notifications', label: t.nav.notifications },
    { href: '/worker/profile', label: t.nav.profile },
  ];

  const ownerLinks = [
    { href: '/owner', label: t.nav.ownerDashboard },
    { href: '/owner/post-job', label: t.nav.postJob },
    { href: '/owner/jobs', label: t.nav.myJobs },
    { href: '/owner/applicants', label: t.nav.applicants },
    { href: '/owner/profile', label: t.nav.businessProfile },
    { href: '/owner/notifications', label: t.nav.notifications },
  ];

  const activeLinks = isWorker ? workerLinks : isOwner ? ownerLinks : !isAdmin ? visitorLinks : [];

  return (
    <header
      style={{
        background: 'var(--ks-surface)',
        borderBottom: '1px solid var(--ks-border)',
        position: 'sticky',
        top: 0,
        zIndex: 30,
      }}
    >
      <div
        className="ks-container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          minHeight: '68px',
        }}
      >
        <Link
          href={isWorker ? '/worker' : isOwner ? '/owner' : isAdmin ? '/admin' : '/'}
          style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}
        >
          <BrandMark size={38} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 800,
                fontSize: '18px',
                color: 'var(--ks-navy)',
                lineHeight: 1.1,
              }}
            >
              {t.common.appName}
            </div>
            <div
              style={{
                fontSize: '11px',
                color: 'var(--ks-text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '190px',
              }}
            >
              {t.common.yeolaNotice}
            </div>
          </div>
        </Link>

        {/* Desktop Single-Line Navigation */}
        <nav className="ks-nav-desktop" aria-label="Main navigation" style={{ gap: '4px' }}>
          {activeLinks.map((item) => (
            <Link key={item.href} href={item.href} style={navLinkStyle(item.href)}>
              {item.label}
            </Link>
          ))}

          {isAdmin && (
            <Link href="/admin" style={navLinkStyle('/admin')}>
              {t.nav.adminPanel}
            </Link>
          )}

          <select
            aria-label={t.common.languageLabel}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="ks-input"
            style={{ width: 'auto', minHeight: '42px', padding: '6px 10px', fontSize: '13px' }}
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>
                {LOCALE_LABELS[loc]}
              </option>
            ))}
          </select>

          {!user ? (
            <>
              <Link
                href="/login"
                className="ks-btn ks-btn-outline"
                style={{ minHeight: '42px', padding: '8px 14px', fontSize: '14px' }}
              >
                {t.nav.login}
              </Link>
              <Link
                href="/register"
                className="ks-btn ks-btn-primary"
                style={{ minHeight: '42px', padding: '8px 14px', fontSize: '14px' }}
              >
                {t.nav.register}
              </Link>
            </>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="ks-btn ks-btn-navy"
              style={{ minHeight: '42px', padding: '8px 14px', fontSize: '14px' }}
            >
              {t.nav.logout}
            </button>
          )}
        </nav>

        {/* Mobile Controls (Language + Hamburger) */}
        <div className="ks-nav-mobile-trigger" style={{ alignItems: 'center', gap: '8px' }}>
          <select
            aria-label={t.common.languageLabel}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="ks-input"
            style={{ width: 'auto', minHeight: '42px', padding: '6px 8px', fontSize: '13px' }}
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>
                {LOCALE_LABELS[loc]}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-label={t.nav.menu}
            onClick={() => setDrawerOpen((v) => !v)}
            className="ks-btn ks-btn-outline"
            style={{ minHeight: '44px', padding: '8px 12px' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d={drawerOpen ? 'M6 6L18 18M6 18L18 6' : 'M4 6H20M4 12H20M4 18H20'}
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Hamburger Drawer */}
      {drawerOpen && (
        <div className="ks-nav-drawer">
          {activeLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className="ks-btn ks-btn-outline"
              style={{
                justifyContent: 'flex-start',
                background: pathname === item.href ? 'var(--ks-pale-yellow)' : 'var(--ks-surface)',
              }}
            >
              {item.label}
            </Link>
          ))}

          {isAdmin && (
            <>
              {(
                [
                  { key: 'OVERVIEW', label: t.nav.ownerDashboard },
                  { key: 'USERS', label: t.nav.users },
                  { key: 'SHOPS', label: t.nav.businesses },
                  { key: 'VERIFICATION', label: t.nav.verification },
                  { key: 'JOBS', label: t.nav.jobs },
                  { key: 'CATEGORIES', label: t.nav.categories },
                  { key: 'VILLAGES', label: t.nav.villages },
                  { key: 'COMPLAINTS', label: t.nav.reports },
                  { key: 'AUDIT', label: t.nav.auditLogs },
                ] as Array<{ key: AdminTabKey; label: string }>
              ).map((item) => (
                <Link
                  key={item.key}
                  href={item.key === 'OVERVIEW' ? '/admin' : `/admin?tab=${item.key}`}
                  onClick={(e) => {
                    if (pathname === '/admin') {
                      e.preventDefault();
                      dispatchAdminTab(item.key);
                    }
                    setDrawerOpen(false);
                  }}
                  className="ks-btn ks-btn-outline"
                  style={{ justifyContent: 'flex-start' }}
                >
                  {item.label}
                </Link>
              ))}
            </>
          )}

          {!user ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <Link
                href="/login"
                onClick={() => setDrawerOpen(false)}
                className="ks-btn ks-btn-outline"
              >
                {t.nav.login}
              </Link>
              <Link
                href="/register"
                onClick={() => setDrawerOpen(false)}
                className="ks-btn ks-btn-primary"
              >
                {t.nav.register}
              </Link>
            </div>
          ) : (
            <button type="button" onClick={handleLogout} className="ks-btn ks-btn-navy">
              {t.nav.logout}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
