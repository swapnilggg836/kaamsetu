'use client';

import Link from 'next/link';
import { useI18n } from './I18nProvider';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div
      className="ks-card"
      role="status"
      aria-live="polite"
      style={{ display: 'grid', gap: '12px', padding: '24px' }}
    >
      <div
        style={{
          height: '16px',
          width: '45%',
          background: '#E2E8F0',
          borderRadius: '8px',
        }}
      />
      <div
        style={{
          height: '14px',
          width: '80%',
          background: '#EDF2F7',
          borderRadius: '8px',
        }}
      />
      <div style={{ fontSize: '14px', color: 'var(--ks-text-muted)', fontWeight: 600 }}>
        {label ?? t.common.loading}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div
      className="ks-card"
      role="alert"
      style={{
        background: 'var(--ks-error-bg)',
        borderColor: '#FECACA',
        display: 'grid',
        gap: '12px',
      }}
    >
      <div style={{ color: 'var(--ks-error)', fontWeight: 700 }}>{message}</div>
      {onRetry && (
        <div>
          <button type="button" onClick={onRetry} className="ks-btn ks-btn-outline">
            {t.common.retry}
          </button>
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  message,
  ctaLabel,
  ctaHref,
}: {
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  return (
    <div
      className="ks-card"
      style={{ display: 'grid', gap: '12px', textAlign: 'center', padding: '28px 18px' }}
    >
      <div style={{ color: 'var(--ks-text-muted)', fontSize: '15px' }}>{message}</div>
      {ctaLabel && ctaHref && (
        <div>
          <Link href={ctaHref} className="ks-btn ks-btn-primary">
            {ctaLabel}
          </Link>
        </div>
      )}
    </div>
  );
}
