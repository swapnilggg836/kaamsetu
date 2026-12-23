'use client';

import React, { createContext, useContext, useState } from 'react';
import {
  DEFAULT_LOCALE,
  Locale,
  SUPPORTED_LOCALES,
  TranslationDictionary,
  getMessages,
  resolveLocale,
} from '@kaamsetu/shared';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslationDictionary;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => undefined,
  t: getMessages(DEFAULT_LOCALE),
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('kaamsetu_locale');
      return resolveLocale(saved);
    }
    return DEFAULT_LOCALE;
  });

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kaamsetu_locale', next);
    }
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t: getMessages(locale) }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export { SUPPORTED_LOCALES };
