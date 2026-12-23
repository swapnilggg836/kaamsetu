import type { Metadata } from 'next';
import Link from 'next/link';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import { AuthProvider } from '@/components/AuthProvider';
import { I18nProvider } from '@/components/I18nProvider';
import { MobileBottomBar } from '@/components/MobileBottomBar';
import { Navbar } from '@/components/Navbar';
import { OfflineNotice } from '@/components/OfflineNotice';
import './globals.css';

export const metadata: Metadata = {
  title: 'KaamSetu | Yeola Taluka',
  description: 'Hyperlocal job marketplace for Yeola Taluka, Nashik',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mr">
      <body>
        <I18nProvider>
          <AuthProvider>
            <OfflineNotice />
            <Navbar />
            <main className="ks-has-bottom-bar">{children}</main>
            <MobileBottomBar />
            <footer
              style={{
                borderTop: '1px solid var(--ks-border)',
                marginTop: '40px',
                padding: '16px 0',
                background: 'var(--ks-surface)',
              }}
            >
              <div
                className="ks-container"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  fontSize: '13px',
                  color: 'var(--ks-text-muted)',
                }}
              >
                <span>KaamSetu • Yeola Taluka, Nashik</span>
                <Link href="/privacy" style={{ textDecoration: 'underline' }}>
                  Privacy & Safety / गोपनीयता
                </Link>
              </div>
            </footer>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
