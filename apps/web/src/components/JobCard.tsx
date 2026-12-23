'use client';

import Link from 'next/link';
import { PaymentType, WorkMode } from '@kaamsetu/shared';
import { CategoryVisual } from './CategoryVisual';
import { useI18n } from './I18nProvider';

export interface JobCardData {
  id: string;
  title: string;
  workerCount: number;
  acceptedCount?: number;
  remainingSlots: number;
  paymentType?: PaymentType;
  rateAmount: number;
  paymentUnit: string;
  workMode: string;
  publishedAt?: string | null;
  deadlineAt?: string | null;
  businessName: string;
  businessVerificationStatus?: string;
  villageCanonicalName: string;
  villageMarathiName?: string | null;
  villageHindiName?: string | null;
  categoryDisplayName?: string | null;
  categoryIconKey?: string | null;
}

export function JobCard({ job, rightAction }: { job: JobCardData; rightAction?: React.ReactNode }) {
  const { locale, t } = useI18n();

  const villageName =
    locale === 'hi'
      ? (job.villageHindiName ?? job.villageCanonicalName)
      : locale === 'mr'
        ? (job.villageMarathiName ?? job.villageCanonicalName)
        : job.villageCanonicalName;

  const workModeLabel =
    job.workMode === WorkMode.REMOTE
      ? t.jobs.remote
      : job.workMode === WorkMode.HYBRID
        ? t.jobs.hybrid
        : t.jobs.onsite;

  return (
    <article
      className="ks-card"
      style={{
        display: 'grid',
        gap: '12px',
        alignContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
        <CategoryVisual iconKey={job.categoryIconKey ?? 'package'} size={54} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '8px',
              alignItems: 'flex-start',
            }}
          >
            <Link
              href={`/jobs/${job.id}`}
              style={{
                fontWeight: 800,
                fontSize: '16px',
                color: 'var(--ks-navy)',
                lineHeight: 1.3,
              }}
            >
              {job.title}
            </Link>
            {rightAction}
          </div>
          <div
            style={{
              fontSize: '13px',
              color: 'var(--ks-text-muted)',
              marginTop: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flexWrap: 'wrap',
            }}
          >
            <span>{job.businessName}</span>
            {job.businessVerificationStatus === 'VERIFIED' && (
              <span
                title={t.business.verifiedBadge}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background: '#2563EB',
                  color: '#FFFFFF',
                  fontSize: '10px',
                  fontWeight: 800,
                }}
              >
                ✓
              </span>
            )}
            <span>• {villageName}</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {job.categoryDisplayName && (
          <span className="ks-pill" style={{ background: '#F1F5F9', color: 'var(--ks-navy)' }}>
            {job.categoryDisplayName}
          </span>
        )}
        <span
          className="ks-pill"
          style={{ background: 'var(--ks-pale-yellow)', color: 'var(--ks-navy)' }}
        >
          {workModeLabel}
        </span>
        <span
          className="ks-pill"
          style={{ background: 'var(--ks-success-bg)', color: 'var(--ks-success)' }}
        >
          {t.dashboard.availableBadge} ({job.remainingSlots}/{job.workerCount})
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
          paddingTop: '4px',
          borderTop: '1px solid var(--ks-bg)',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '17px', color: 'var(--ks-success)' }}>
            ₹{job.rateAmount} / {job.paymentUnit}
          </div>
          {job.publishedAt && (
            <div style={{ fontSize: '11px', color: 'var(--ks-text-muted)' }}>
              {t.jobs.postedOn}: {new Date(job.publishedAt).toLocaleDateString('en-IN')}
            </div>
          )}
        </div>

        <Link
          href={`/jobs/${job.id}`}
          className="ks-btn ks-btn-primary"
          style={{ minHeight: '44px', padding: '8px 16px', fontSize: '14px' }}
        >
          {t.jobs.applyNow}
        </Link>
      </div>
    </article>
  );
}
