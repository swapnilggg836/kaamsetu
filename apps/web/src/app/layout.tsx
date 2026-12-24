import type { Metadata } from 'next';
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
import { PublicFooter } from '@/components/PublicFooter';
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
            <PublicFooter />
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
