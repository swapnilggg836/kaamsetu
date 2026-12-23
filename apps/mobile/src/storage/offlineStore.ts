import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_LOCALE,
  Locale,
  QueuedOfflineMutation,
  enqueueOfflineMutation,
  flushOfflineMutations,
  resolveLocale,
} from '@kaamsetu/shared';

const KEYS = {
  locale: 'kaamsetu:locale',
  token: 'kaamsetu:access_token',
  signupDraft: 'kaamsetu:signup_draft',
  categoriesCache: 'kaamsetu:categories_cache',
  villagesCache: 'kaamsetu:villages_cache',
  offlineQueue: 'kaamsetu:offline_queue',
};

export interface SignupDraft {
  mobile: string;
  displayName: string;
  villageId: string;
  skillIds: string[];
  updatedAt: string;
}

export async function loadSavedLocale(): Promise<Locale> {
  try {
    const val = await AsyncStorage.getItem(KEYS.locale);
    return resolveLocale(val);
  } catch {
    return DEFAULT_LOCALE;
  }
}

export async function saveLocale(locale: Locale): Promise<void> {
  await AsyncStorage.setItem(KEYS.locale, locale).catch(() => undefined);
}

export async function loadAccessToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.token);
  } catch {
    return null;
  }
}

export async function saveAccessToken(token: string | null): Promise<void> {
  if (token) {
    await AsyncStorage.setItem(KEYS.token, token).catch(() => undefined);
  } else {
    await AsyncStorage.removeItem(KEYS.token).catch(() => undefined);
  }
}

export async function loadSignupDraft(): Promise<SignupDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.signupDraft);
    return raw ? (JSON.parse(raw) as SignupDraft) : null;
  } catch {
    return null;
  }
}

export async function saveSignupDraft(draft: SignupDraft | null): Promise<void> {
  if (draft) {
    await AsyncStorage.setItem(KEYS.signupDraft, JSON.stringify(draft)).catch(() => undefined);
  } else {
    await AsyncStorage.removeItem(KEYS.signupDraft).catch(() => undefined);
  }
}

export async function loadCachedJson<T>(keyType: 'categories' | 'villages'): Promise<T | null> {
  const key = keyType === 'categories' ? KEYS.categoriesCache : KEYS.villagesCache;
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function saveCachedJson(
  keyType: 'categories' | 'villages',
  value: unknown,
): Promise<void> {
  const key = keyType === 'categories' ? KEYS.categoriesCache : KEYS.villagesCache;
  await AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
}

export async function loadOfflineQueue(): Promise<QueuedOfflineMutation[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.offlineQueue);
    return raw ? (JSON.parse(raw) as QueuedOfflineMutation[]) : [];
  } catch {
    return [];
  }
}

export async function pushOfflineMutation(
  item: Omit<QueuedOfflineMutation, 'attempts' | 'createdAt'>,
): Promise<QueuedOfflineMutation[]> {
  const current = await loadOfflineQueue();
  const next = enqueueOfflineMutation(current, item);
  await AsyncStorage.setItem(KEYS.offlineQueue, JSON.stringify(next)).catch(() => undefined);
  return next;
}

export async function syncOfflineQueue(
  executor: (item: QueuedOfflineMutation) => Promise<boolean>,
): Promise<{ remaining: QueuedOfflineMutation[]; syncedCount: number }> {
  const current = await loadOfflineQueue();
  if (current.length === 0) {
    return { remaining: [], syncedCount: 0 };
  }
  const result = await flushOfflineMutations(current, executor);
  await AsyncStorage.setItem(KEYS.offlineQueue, JSON.stringify(result.remaining)).catch(
    () => undefined,
  );
  return result;
}
