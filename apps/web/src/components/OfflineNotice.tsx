'use client';

import { useEffect, useState } from 'react';
import { useI18n } from './I18nProvider';

export function OfflineNotice() {
  const { t } = useI18n();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const syncStatus = () => setOffline(!window.navigator.onLine);
    syncStatus();
    window.addEventListener('online', syncStatus);
    window.addEventListener('offline', syncStatus);
    return () => {
      window.removeEventListener('online', syncStatus);
      window.removeEventListener('offline', syncStatus);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="alert"
      className="ks-badge-warn"
      style={{
        borderRadius: 0,
        textAlign: 'center',
        fontWeight: 600,
      }}
    >
      {t.offline.offlineBanner}
    </div>
  );
}
