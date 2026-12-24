'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ADMIN_ROLES } from '@kaamsetu/shared';
import { useAuth } from '@/components/AuthProvider';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';

type AdminStep = 'MOBILE' | 'OTP' | 'MFA';

export default function AdminLoginPage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { token, user, setSession, refreshAuth, logout } = useAuth();

  const [step, setStep] = useState<AdminStep>('MOBILE');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const isAdmin = (ADMIN_ROLES as readonly string[]).includes(user.role);
    if (isAdmin && user.mfaVerified) {
      router.replace('/admin');
      return;
    }
    if (isAdmin && !user.mfaVerified && token) {
      setActiveToken(token);
      setStep('MFA');
      if (!user.mfaEnabled && !mfaSecret) {
        apiFetch<{ secret: string }>('/auth/mfa/setup', { method: 'POST', token, locale })
          .then((res) => setMfaSecret(res.secret))
          .catch(() => undefined);
      }
    }
  }, [user, token, router, locale, mfaSecret]);

  const handleRequestOtp = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        locale,
        body: JSON.stringify({ mobile, preferredLanguage: locale }),
      });
      setStep('OTP');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        mfaRequired?: boolean;
        user: { role: string; mfaEnabled: boolean };
      }>('/auth/otp/verify', {
        method: 'POST',
        locale,
        body: JSON.stringify({ mobile, otp, preferredLanguage: locale }),
      });

      if (!(ADMIN_ROLES as readonly string[]).includes(res.user.role)) {
        await apiFetch('/auth/logout', { method: 'POST', token: res.accessToken }).catch(
          () => undefined,
        );
        await logout();
        setError(t.auth.adminOnlyError);
        setStep('MOBILE');
        setOtp('');
        return;
      }

      const loadedUser = await setSession(res.accessToken, res.refreshToken);
      if (res.mfaRequired === false || loadedUser?.mfaVerified) {
        router.push('/admin');
        return;
      }
      setActiveToken(res.accessToken);
      if (!res.user.mfaEnabled) {
        const setup = await apiFetch<{ secret: string }>('/auth/mfa/setup', {
          method: 'POST',
          token: res.accessToken,
          locale,
        }).catch(() => null);
        if (setup?.secret) {
          setMfaSecret(setup.secret);
        }
      }
      setStep('MFA');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMfa = async () => {
    const authToken = activeToken ?? token;
    if (!authToken) return;
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/auth/mfa/verify', {
        method: 'POST',
        token: authToken,
        locale,
        body: JSON.stringify({ code: mfaCode }),
      });
      await refreshAuth();
      router.push('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.MFA_INVALID);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ks-container" style={{ padding: '40px 16px', maxWidth: '480px' }}>
      <div
        className="ks-card"
        style={{ display: 'grid', gap: '16px', borderTop: '4px solid var(--ks-navy)' }}
      >
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: '24px', color: 'var(--ks-navy)' }}>
            {t.auth.adminLoginTitle}
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--ks-text-muted)' }}>
            {t.auth.adminLoginSubtitle}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#FEF2F2',
              color: 'var(--ks-error)',
              border: '1px solid #FECACA',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '14px',
            }}
          >
            {error}
          </div>
        )}

        {step === 'MOBILE' && (
          <>
            <div>
              <label
                htmlFor="admin-mobile-input"
                style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}
              >
                {t.auth.mobileLabel}
              </label>
              <input
                id="admin-mobile-input"
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && mobile.trim().length >= 10 && !busy) {
                    void handleRequestOtp();
                  }
                }}
                placeholder={t.auth.mobilePlaceholder}
                className="ks-input"
              />
            </div>

            <button
              type="button"
              className="ks-btn ks-btn-navy"
              disabled={busy || mobile.trim().length < 10}
              onClick={handleRequestOtp}
            >
              {t.auth.sendOtp}
            </button>
          </>
        )}

        {step === 'OTP' && (
          <>
            <div>
              <label
                htmlFor="admin-otp-input"
                style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}
              >
                {t.auth.otpLabel}
              </label>
              <input
                id="admin-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && otp.length === 6 && !busy) {
                    void handleVerifyOtp();
                  }
                }}
                className="ks-input"
              />
            </div>

            <button
              type="button"
              className="ks-btn ks-btn-navy"
              disabled={busy || otp.length !== 6}
              onClick={handleVerifyOtp}
            >
              {t.auth.verifyOtp}
            </button>
          </>
        )}

        {step === 'MFA' && (
          <>
            <div>
              <h2 style={{ margin: '0 0 6px', fontSize: '18px', color: 'var(--ks-navy)' }}>
                {t.auth.mfaTitle}
              </h2>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--ks-text-muted)' }}>
                {t.auth.mfaSubtitle}
              </p>
            </div>

            {mfaSecret && (
              <div className="ks-badge-warn">
                <div>{t.auth.mfaSetupPrompt}</div>
                <div style={{ fontWeight: 800, marginTop: '6px', wordBreak: 'break-all' }}>
                  {t.auth.mfaSecretLabel}: {mfaSecret}
                </div>
              </div>
            )}

            <input
              id="admin-mfa-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && mfaCode.length === 6 && !busy) {
                  void handleVerifyMfa();
                }
              }}
              placeholder={t.auth.mfaCodePlaceholder}
              className="ks-input"
            />

            <button
              type="button"
              className="ks-btn ks-btn-navy"
              disabled={busy || mfaCode.length !== 6}
              onClick={handleVerifyMfa}
            >
              {t.auth.mfaVerify}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
