'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ADMIN_ROLES, UserRole } from '@kaamsetu/shared';
import { getDashboardPathForRole, useAuth } from './AuthProvider';
import { BrandMark } from './BrandMark';
import { useI18n } from './I18nProvider';
import { apiFetch } from '@/lib/api';

type Step = 'MOBILE' | 'CONFIRM' | 'OTP' | 'DONE';

export function OtpAuthCard({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { user, setSession } = useAuth();

  const [role, setRole] = useState<UserRole.WORKER | UserRole.BUSINESS_OWNER>(UserRole.WORKER);
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<Step>('MOBILE');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === 'register' && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('role') === UserRole.BUSINESS_OWNER) {
        setRole(UserRole.BUSINESS_OWNER);
      }
    }
  }, [mode]);

  useEffect(() => {
    if (user && step !== 'DONE') {
      if (user.role === UserRole.WORKER && !user.workerProfile) {
        router.replace('/worker/setup');
        return;
      }
      router.replace(getDashboardPathForRole(user.role, Boolean(user.mfaVerified)));
    }
  }, [user, step, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ cooldownSeconds: number }>('/auth/otp/request', {
        method: 'POST',
        locale,
        body: JSON.stringify({ mobile, preferredLanguage: locale }),
      });
      setCooldown(res.cooldownSeconds);
      setStep('OTP');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t.offline.offlineBanner);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const payload =
        mode === 'register'
          ? { mobile, otp, requestedRole: role, preferredLanguage: locale }
          : { mobile, otp, preferredLanguage: locale };

      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        isNewUser?: boolean;
        user: { role: string; mobileMasked: string };
      }>('/auth/otp/verify', {
        method: 'POST',
        locale,
        body: JSON.stringify(payload),
      });

      setStep('DONE');
      const loadedUser = await setSession(res.accessToken, res.refreshToken);
      const actualRole = loadedUser?.role ?? res.user.role;
      if ((ADMIN_ROLES as readonly string[]).includes(actualRole)) {
        router.push(loadedUser?.mfaVerified ? '/admin' : '/admin/login');
        return;
      }
      if (actualRole === UserRole.WORKER && !loadedUser?.workerProfile) {
        router.push('/worker/setup');
        return;
      }
      router.push(getDashboardPathForRole(actualRole));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'register' ? t.auth.registerTitle : t.auth.loginTitle;
  const subtitle = mode === 'register' ? t.auth.registerSubtitle : t.auth.loginSubtitle;

  return (
    <div className="ks-container" style={{ padding: '28px 16px', maxWidth: '480px' }}>
      <div
        className="ks-card"
        style={{
          display: 'grid',
          gap: '18px',
          borderTop: '5px solid var(--ks-navy)',
          padding: '24px 20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            textAlign: 'center',
          }}
        >
          <BrandMark size={56} />
          <div style={{ fontWeight: 800, fontSize: '20px', color: 'var(--ks-navy)' }}>
            {t.common.appName}
          </div>
          <h1 style={{ margin: '4px 0 0', fontSize: '22px', color: 'var(--ks-navy)' }}>{title}</h1>
          <p
            style={{ margin: 0, fontSize: '14px', color: 'var(--ks-text-muted)', lineHeight: 1.45 }}
          >
            {subtitle}
          </p>
        </div>

        {/* Step Indicator */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
          {(['MOBILE', 'CONFIRM', 'OTP'] as const).map((s, idx) => {
            const active =
              step === s ||
              (step === 'DONE' && s === 'OTP') ||
              (step === 'OTP' && idx < 2) ||
              (step === 'CONFIRM' && idx === 0);
            return (
              <div
                key={s}
                style={{
                  height: '5px',
                  borderRadius: '999px',
                  background: active ? 'var(--ks-yellow)' : 'var(--ks-border)',
                }}
              />
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: 'var(--ks-error-bg)',
              color: 'var(--ks-error)',
              border: '1px solid #FECACA',
              borderRadius: '10px',
              padding: '10px 14px',
              fontSize: '14px',
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {step === 'MOBILE' && (
          <>
            {mode === 'register' && (
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>
                  {t.auth.roleLabel}
                </label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '10px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRole(UserRole.WORKER)}
                    className={`ks-btn ${role === UserRole.WORKER ? 'ks-btn-navy' : 'ks-btn-outline'}`}
                  >
                    {t.auth.roleWorker}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole(UserRole.BUSINESS_OWNER)}
                    className={`ks-btn ${
                      role === UserRole.BUSINESS_OWNER ? 'ks-btn-navy' : 'ks-btn-outline'
                    }`}
                  >
                    {t.auth.roleOwner}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor={`${mode}-mobile-input`}
                style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}
              >
                {t.auth.mobileLabel}
              </label>
              <input
                id={`${mode}-mobile-input`}
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && mobile.trim().length >= 10) {
                    setError(null);
                    setStep('CONFIRM');
                  }
                }}
                placeholder={t.auth.mobilePlaceholder}
                className="ks-input"
              />
            </div>

            <button
              type="button"
              className="ks-btn ks-btn-primary"
              style={{ width: '100%' }}
              disabled={mobile.trim().length < 10}
              onClick={() => {
                setError(null);
                setStep('CONFIRM');
              }}
            >
              {t.auth.sendOtp}
            </button>

            <div style={{ fontSize: '14px', color: 'var(--ks-text-muted)', textAlign: 'center' }}>
              {mode === 'register' ? (
                <>
                  {t.auth.haveAccountPrompt}{' '}
                  <Link href="/login" style={{ color: 'var(--ks-navy)', fontWeight: 700 }}>
                    {t.nav.login}
                  </Link>
                </>
              ) : (
                <>
                  {t.auth.noAccountPrompt}{' '}
                  <Link href="/register" style={{ color: 'var(--ks-navy)', fontWeight: 700 }}>
                    {t.nav.register}
                  </Link>
                </>
              )}
            </div>
          </>
        )}

        {step === 'CONFIRM' && (
          <>
            <p style={{ margin: 0, textAlign: 'center' }}>{t.auth.confirmMobilePrompt}</p>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: 'var(--ks-navy)',
                textAlign: 'center',
                background: 'var(--ks-pale-yellow)',
                padding: '12px',
                borderRadius: '12px',
              }}
            >
              {mobile}
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ks-btn ks-btn-outline"
                style={{ flex: '1 1 120px' }}
                onClick={() => setStep('MOBILE')}
              >
                {t.auth.editNumber}
              </button>
              <button
                type="button"
                className="ks-btn ks-btn-primary"
                style={{ flex: '2 1 160px' }}
                disabled={busy}
                onClick={handleRequestOtp}
              >
                {busy ? t.common.loading : t.common.confirm}
              </button>
            </div>
          </>
        )}

        {step === 'OTP' && (
          <>
            <div>
              <label
                htmlFor={`${mode}-otp-input`}
                style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}
              >
                {t.auth.otpLabel}
              </label>
              <input
                id={`${mode}-otp-input`}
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
              className="ks-btn ks-btn-primary"
              style={{ width: '100%' }}
              disabled={busy || otp.length !== 6}
              onClick={handleVerifyOtp}
            >
              {busy ? t.common.loading : t.auth.verifyOtp}
            </button>

            <button
              type="button"
              className="ks-btn ks-btn-outline"
              style={{ width: '100%' }}
              disabled={cooldown > 0 || busy}
              onClick={handleRequestOtp}
            >
              {cooldown > 0 ? `${t.auth.resendIn} ${cooldown} ${t.auth.seconds}` : t.auth.resendOtp}
            </button>
          </>
        )}

        {step === 'DONE' && (
          <div
            style={{
              background: 'var(--ks-success-bg)',
              color: 'var(--ks-success)',
              padding: '14px',
              borderRadius: '12px',
              fontWeight: 700,
              textAlign: 'center',
            }}
          >
            {t.auth.sessionSaved}
          </div>
        )}

        <p
          style={{
            margin: 0,
            fontSize: '12px',
            color: 'var(--ks-text-muted)',
            textAlign: 'center',
            lineHeight: 1.4,
          }}
        >
          {t.auth.consentText}
        </p>
      </div>
    </div>
  );
}
