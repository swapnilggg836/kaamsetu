import { DEFAULT_LOCALE, ErrorCode, Locale, SUPPORTED_LOCALES } from '../enums';
import { enMessages, type TranslationDictionary } from './locales/en';
export type { TranslationDictionary };
import { hiMessages, hiReviewMetadata } from './locales/hi';
import { mrMessages, mrReviewMetadata } from './locales/mr';

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  mr: mrMessages,
  hi: hiMessages,
  en: enMessages,
};

export const TRANSLATION_REVIEW_STATUS = {
  mr: mrReviewMetadata,
  hi: hiReviewMetadata,
  en: { locale: 'en' as const, needsNativeReview: false },
};

export function resolveLocale(input?: string | null): Locale {
  if (!input) {
    return DEFAULT_LOCALE;
  }
  const normalized = input.trim().toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(normalized)
    ? (normalized as Locale)
    : DEFAULT_LOCALE;
}

export function getMessages(locale?: string | null): TranslationDictionary {
  return TRANSLATIONS[resolveLocale(locale)];
}

export function getLocalizedErrorMessage(code: ErrorCode | string, locale?: string | null): string {
  const dict = getMessages(locale);
  const errors = dict.errors as Record<string, string>;
  return errors[code] ?? dict.errors.INTERNAL_ERROR;
}
