'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandMark } from './BrandMark';
import { useI18n } from './I18nProvider';

const PRIVATE_PREFIXES = [
  '/worker',
  '/owner',
  '/admin',
  '/applications',
  '/saved-jobs',
  '/notifications',
  '/reports',
  '/forbidden',
];

export function PublicFooter() {
  const pathname = usePathname();
  const { t } = useI18n();

  const isPrivateRoute = PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isPrivateRoute) {
    return null;
  }

  const links = [
    { href: '/about', label: t.nav.about },
    { href: '/how-it-works', label: t.nav.howItWorks },
    { href: '/contact', label: t.nav.contact },
    { href: '/help', label: t.nav.help },
    { href: '/privacy', label: t.footer.privacy },
    { href: '/terms', label: t.footer.terms },
    { href: '/safety', label: t.footer.safety },
    { href: '/help#report', label: t.footer.reportProblem },
  ];

  return (
    <footer
      style={{
        background: 'var(--ks-navy)',
        color: '#E2E8F0',
        marginTop: '48px',
        borderTop: '4px solid var(--ks-yellow)',
      }}
    >
      <div
        className="ks-container"
        style={{
          paddingTop: '28px',
          paddingBottom: '24px',
          display: 'grid',
          gap: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '20px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'grid', gap: '8px', maxWidth: '340px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BrandMark size={36} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '18px', color: '#FFFFFF' }}>
                  {t.common.appName}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ks-pale-yellow)', fontWeight: 600 }}>
                  {t.footer.serviceAreaLabel}
                </div>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: '#CBD5E1', lineHeight: 1.5 }}>
              {t.footer.taglineNote}
            </p>
          </div>

          <nav
            aria-label="Footer links"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '10px 18px',
              flex: '1 1 360px',
            }}
          >
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#F8FAFC',
                  padding: '6px 0',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.14)',
            paddingTop: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            fontSize: '12px',
            color: '#CBD5E1',
          }}
        >
          <span>{t.common.yeolaNotice}</span>
          <span>
            {t.common.appName} • {t.footer.serviceAreaLabel}
          </span>
        </div>
      </div>
    </footer>
  );
}
