import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCALE,
  ErrorCode,
  TRANSLATIONS,
  TRANSLATION_REVIEW_STATUS,
  enqueueOfflineMutation,
  flushOfflineMutations,
  getLocalizedErrorMessage,
  getMessages,
  normalizeIndianMobile,
  normalizeTaxonomyText,
  resolveLocale,
} from '../index';

describe('shared mobile normalization, localization parity & offline queue', () => {
  it('normalizes valid Indian mobile numbers to +91 format', () => {
    assert.equal(normalizeIndianMobile('9876543210'), '+919876543210');
    assert.equal(normalizeIndianMobile('09876543210'), '+919876543210');
    assert.equal(normalizeIndianMobile('91 98765-43210'), '+919876543210');
    assert.equal(normalizeIndianMobile('+91 (98765) 43210'), '+919876543210');
  });

  it('rejects invalid Indian mobile numbers', () => {
    assert.equal(normalizeIndianMobile('1234567890'), null);
    assert.equal(normalizeIndianMobile('987654321'), null);
    assert.equal(normalizeIndianMobile('abcd987654'), null);
  });

  it('defaults to Marathi locale and ensures 100% key parity across mr, hi, and en', () => {
    assert.equal(DEFAULT_LOCALE, 'mr');
    assert.equal(resolveLocale(undefined), 'mr');
    assert.equal(resolveLocale('hi-IN'), 'hi');
    assert.equal(resolveLocale('en-US'), 'en');
    assert.equal(resolveLocale('fr'), 'mr');
    assert.equal(TRANSLATION_REVIEW_STATUS.mr.needsNativeReview, true);
    assert.equal(TRANSLATION_REVIEW_STATUS.hi.needsNativeReview, true);
    assert.equal(getMessages('mr').nav.login, 'लॉगिन');
    assert.ok(getLocalizedErrorMessage(ErrorCode.OUT_OF_SERVICE_AREA, 'mr').includes('येवला'));

    const enSections = Object.keys(TRANSLATIONS.en) as Array<keyof typeof TRANSLATIONS.en>;
    for (const section of enSections) {
      const enKeys = Object.keys(TRANSLATIONS.en[section]);
      for (const key of enKeys) {
        const mrVal = (TRANSLATIONS.mr[section] as Record<string, string>)[key];
        const hiVal = (TRANSLATIONS.hi[section] as Record<string, string>)[key];
        assert.ok(mrVal && mrVal.trim().length > 0, `Missing mr.${section}.${key}`);
        assert.ok(hiVal && hiVal.trim().length > 0, `Missing hi.${section}.${key}`);
      }
    }
  });

  it('normalizes taxonomy strings for duplicate detection', () => {
    assert.equal(normalizeTaxonomyText('  Saree   Packing '), 'saree packing');
  });

  it('deduplicates offline mutations by idempotencyKey and flushes safely', async () => {
    let q = enqueueOfflineMutation([], {
      id: '1',
      idempotencyKey: 'apply-job-1',
      path: '/jobs/1/applications',
      method: 'POST',
      body: { workerContactConsent: true },
    });
    q = enqueueOfflineMutation(q, {
      id: '2',
      idempotencyKey: 'apply-job-1',
      path: '/jobs/1/applications',
      method: 'POST',
      body: { workerContactConsent: true },
    });
    assert.equal(q.length, 1);

    // Failed flush keeps item and increments attempts
    const failed = await flushOfflineMutations(q, async () => false);
    assert.equal(failed.syncedCount, 0);
    assert.equal(failed.remaining.length, 1);
    assert.equal(failed.remaining[0].attempts, 1);

    // Successful flush clears queue
    const ok = await flushOfflineMutations(failed.remaining, async () => true);
    assert.equal(ok.syncedCount, 1);
    assert.equal(ok.remaining.length, 0);
  });
});
