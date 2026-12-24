'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ADMIN_ROLES, UserRole } from '@kaamsetu/shared';
import { ADMIN_TAB_EVENT, AdminTabKey, dispatchAdminTab, parseAdminTab } from '@/lib/admin-nav';
import { useAuth } from './AuthProvider';
import { useI18n } from './I18nProvider';
import { apiFetch } from '@/lib/api';

const HIDE_BOTTOM_BAR_PREFIXES = ['/admin/login', '/login', '/register', '/forbidden'];

type NavIcon = 'home' | 'apps' | 'bell' | 'user' | 'briefcase' | 'shield';

interface BottomNavItem {
  href: string;
  label: string;
  badge: number;
  icon: NavIcon;
  exact?: boolean;
  adminTab?: AdminTabKey;
}

export function MobileBottomBar() {
  const pathname = usePathname();
  const { token, user } = useAuth();
  const { locale, t } = useI18n();
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabKey>('OVERVIEW');

  const isWorker = user?.role === UserRole.WORKER;
  const isOwner = user?.role === UserRole.BUSINESS_OWNER;
  const isAdmin = Boolean(user && (ADMIN_ROLES as readonly string[]).includes(user.role));

  const shouldHide =
    !user ||
    (!isWorker && !isOwner && !(isAdmin && pathname.startsWith('/admin'))) ||
    HIDE_BOTTOM_BAR_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname === '/';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      setActiveAdminTab(parseAdminTab(new URLSearchParams(window.location.search).get('tab')));
    };
    const onTab = (ev: Event) => {
      const custom = ev as CustomEvent<AdminTabKey>;
      if (custom.detail) setActiveAdminTab(parseAdminTab(custom.detail));
    };
    sync();
    window.addEventListener(ADMIN_TAB_EVENT, onTab);
    return () => window.removeEventListener(ADMIN_TAB_EVENT, onTab);
  }, [pathname]);

  useEffect(() => {
    if (shouldHide || !isWorker || !token) return;
    apiFetch<{ unreadCount: number }>('/me/notifications?limit=1', { token, locale })
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => undefined);
  }, [shouldHide, isWorker, token, locale, pathname]);

  if (shouldHide) return null;

  const items: BottomNavItem[] = isAdmin
    ? [
        {
          href: '/admin',
          label: t.nav.ownerDashboard,
          badge: 0,
          icon: 'home',
          adminTab: 'OVERVIEW',
        },
        {
          href: '/admin?tab=SHOPS',
          label: t.nav.businesses,
          badge: 0,
          icon: 'briefcase',
          adminTab: 'SHOPS',
        },
        {
          href: '/admin?tab=VERIFICATION',
          label: t.nav.verification,
          badge: 0,
          icon: 'shield',
          adminTab: 'VERIFICATION',
        },
        {
          href: '/admin?tab=COMPLAINTS',
          label: t.nav.reports,
          badge: 0,
          icon: 'bell',
          adminTab: 'COMPLAINTS',
        },
      ]
    : isOwner
      ? [
          {
            href: '/owner',
            label: t.nav.ownerDashboard,
            badge: 0,
            icon: 'home',
            exact: true,
          },
          { href: '/owner/jobs', label: t.nav.myJobs, badge: 0, icon: 'briefcase' },
          { href: '/owner/applicants', label: t.nav.applicants, badge: 0, icon: 'apps' },
          { href: '/owner/profile', label: t.nav.profile, badge: 0, icon: 'user' },
        ]
      : [
          { href: '/worker', label: t.common.home, badge: 0, icon: 'home' },
          { href: '/applications', label: t.nav.myApplications, badge: 0, icon: 'apps' },
          {
            href: '/notifications',
            label: t.nav.notifications,
            badge: unreadCount,
            icon: 'bell',
          },
          { href: '/worker/profile', label: t.nav.profile, badge: 0, icon: 'user' },
        ];

  return (
    <nav className="ks-bottom-bar" aria-label="Mobile bottom navigation">
      {items.map((item) => {
        const active = item.adminTab
          ? activeAdminTab === item.adminTab
          : item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={(e) => {
              if (item.adminTab && pathname === '/admin') {
                e.preventDefault();
                dispatchAdminTab(item.adminTab);
              }
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              minHeight: '52px',
              padding: '4px 2px',
              color: active ? 'var(--ks-navy)' : 'var(--ks-text-muted)',
              fontWeight: active ? 700 : 500,
              fontSize: '11px',
              position: 'relative',
              textAlign: 'center',
            }}
          >
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {item.icon === 'home' && (
                  <path
                    d="M3 10.5L12 3L21 10.5V20A1 1 0 0 1 20 21H4A1 1 0 0 1 3 20V10.5Z"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    fill={active ? 'var(--ks-pale-yellow)' : 'none'}
                  />
                )}
                {item.icon === 'briefcase' && (
                  <path
                    d="M16 7V5A2 2 0 0 0 14 3H10A2 2 0 0 0 8 5V7M4 7H20A1 1 0 0 1 21 8V19A1 1 0 0 1 20 20H4A1 1 0 0 1 3 19V8A1 1 0 0 1 4 7Z"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    fill={active ? 'var(--ks-pale-yellow)' : 'none'}
                    strokeLinecap="round"
                  />
                )}
                {item.icon === 'shield' && (
                  <path
                    d="M12 3L4 6.5V12C4 16.8 7.4 20.6 12 22C16.6 20.6 20 16.8 20 12V6.5L12 3ZM9.5 12.2L11.2 14L15 10"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    fill={active ? 'var(--ks-pale-yellow)' : 'none'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {item.icon === 'apps' && (
                  <path
                    d="M7 4H17L20 7V20H4V4H7ZM8 11H16M8 15H13"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    strokeLinecap="round"
                  />
                )}
                {item.icon === 'bell' && (
                  <path
                    d="M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21S18 15 18 8ZM13.73 21A2 2 0 0 1 10.27 21"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    strokeLinecap="round"
                  />
                )}
                {item.icon === 'user' && (
                  <path
                    d="M20 21V19A4 4 0 0 0 16 15H8A4 4 0 0 0 4 19V21M12 11A4 4 0 1 0 12 3A4 4 0 0 0 12 11Z"
                    stroke="currentColor"
                    strokeWidth={active ? 2.4 : 1.8}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              {item.badge > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-9px',
                    background: 'var(--ks-error)',
                    color: '#FFFFFF',
                    fontSize: '10px',
                    fontWeight: 700,
                    minWidth: '16px',
                    height: '16px',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                  }}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </span>
            <span
              style={{
                maxWidth: '74px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
