'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { NavyWaveHeader } from '@/components/NavyWaveHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ScreenState';
import { apiFetch } from '@/lib/api';

interface NotificationItem {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  deliveryStatus: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const { locale, t } = useI18n();
  const { token, user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    if (!token || !user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [inbox, prefs] = await Promise.all([
        apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/me/notifications', {
          token,
          locale,
        }),
        apiFetch<{ pushEnabled: boolean; smsEnabled: boolean }>('/me/notification-preferences', {
          token,
          locale,
        }),
      ]);
      setItems(inbox.items);
      setUnreadCount(inbox.unreadCount);
      setPushEnabled(prefs.pushEnabled);
      setSmsEnabled(prefs.smsEnabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }, [token, user, locale, t.errors.INTERNAL_ERROR, t.offline.offlineBanner]);

  useEffect(() => {
    if (!authLoading && token && user) {
      void loadInbox();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, token, user, loadInbox]);

  const updatePref = async (patch: { pushEnabled?: boolean; smsEnabled?: boolean }) => {
    if (!token) return;
    try {
      const updated = await apiFetch<{ pushEnabled: boolean; smsEnabled: boolean }>(
        '/me/notification-preferences',
        {
          method: 'PATCH',
          token,
          locale,
          body: JSON.stringify(patch),
        },
      );
      setPushEnabled(updated.pushEnabled);
      setSmsEnabled(updated.smsEnabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    }
  };

  const formatType = (type: string) => {
    if (type.includes('APPLICATION')) return t.notifications.typeApplicationDecision;
    if (type.includes('JOB')) return t.notifications.typeJobUpdated;
    if (type.includes('REPORT')) return t.notifications.typeReportUpdated;
    return t.notifications.typeDefault;
  };

  const formatPayloadSummary = (payload: Record<string, unknown>) => {
    const parts: string[] = [];
    if (typeof payload.jobTitle === 'string') parts.push(payload.jobTitle);
    if (typeof payload.status === 'string') parts.push(payload.status);
    if (typeof payload.applicantLocality === 'string') parts.push(payload.applicantLocality);
    if (payload.amountPaid !== undefined && payload.amountDue !== undefined) {
      parts.push(`₹${String(payload.amountPaid)} / ₹${String(payload.amountDue)}`);
    }
    return parts.join(' • ');
  };

  if (authLoading || loading) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '820px' }}>
        <LoadingState />
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="ks-container" style={{ padding: '24px 16px', maxWidth: '480px' }}>
        <div className="ks-card" style={{ display: 'grid', gap: '12px' }}>
          <p style={{ margin: 0 }}>{t.errors.UNAUTHORIZED}</p>
          <Link href="/login" className="ks-btn ks-btn-primary">
            {t.nav.login}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '18px', paddingBottom: '28px' }}>
      <NavyWaveHeader paddingTop="20px" paddingBottom="16px">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '22px' }}>{t.notifications.inboxTitle}</h1>
            <div style={{ fontSize: '13px', color: 'var(--ks-pale-yellow)', marginTop: '4px' }}>
              {t.notifications.unreadLabel}: {unreadCount}
            </div>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              className="ks-btn ks-btn-primary"
              style={{ minHeight: '42px' }}
              onClick={async () => {
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                  setError(t.offline.offlineBanner);
                  return;
                }
                await apiFetch('/me/notifications/read-all', { method: 'POST', token, locale });
                await loadInbox();
              }}
            >
              {t.notifications.markAllRead}
            </button>
          )}
        </div>
      </NavyWaveHeader>

      <div className="ks-container" style={{ display: 'grid', gap: '14px', maxWidth: '820px' }}>
        <div className="ks-card" style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={pushEnabled}
              onChange={(e) => void updatePref({ pushEnabled: e.target.checked })}
            />
            <span>{t.notifications.pushToggle}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={smsEnabled}
              onChange={(e) => void updatePref({ smsEnabled: e.target.checked })}
            />
            <span>{t.notifications.smsToggle}</span>
          </label>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={() => void loadInbox()} />
        ) : items.length === 0 ? (
          <EmptyState message={t.notifications.noNotifications} />
        ) : (
          items.map((n) => {
            const unread = !n.readAt;
            const summary = formatPayloadSummary(n.payload);
            return (
              <article
                key={n.id}
                className="ks-card"
                style={{
                  background: unread ? 'var(--ks-pale-yellow)' : 'var(--ks-surface)',
                  borderLeft: unread ? '5px solid var(--ks-yellow)' : '1px solid var(--ks-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'grid', gap: '4px', flex: 1, minWidth: '200px' }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>
                      {formatType(n.type)}
                    </strong>
                    <span
                      className="ks-pill"
                      style={{
                        background: unread ? 'var(--ks-navy)' : '#E2E8F0',
                        color: unread ? '#FFFFFF' : '#475569',
                      }}
                    >
                      {unread ? t.notifications.unreadLabel : t.notifications.readLabel}
                    </span>
                  </div>
                  {summary && (
                    <div style={{ fontSize: '14px', color: 'var(--ks-text)' }}>{summary}</div>
                  )}
                  <div style={{ fontSize: '12px', color: 'var(--ks-text-muted)' }}>
                    {new Date(n.createdAt).toLocaleString('en-IN')}
                  </div>
                </div>

                {unread && (
                  <button
                    type="button"
                    className="ks-btn ks-btn-outline"
                    style={{ minHeight: '42px' }}
                    disabled={busyId === n.id}
                    onClick={async () => {
                      setBusyId(n.id);
                      try {
                        await apiFetch(`/me/notifications/${n.id}/read`, {
                          method: 'PATCH',
                          token,
                          locale,
                        });
                        await loadInbox();
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    ✓ {t.notifications.markRead}
                  </button>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
