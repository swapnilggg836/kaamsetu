export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';

export class NetworkUnavailableError extends Error {
  constructor(message = 'Network unavailable') {
    super(message);
    this.name = 'NetworkUnavailableError';
  }
}

export async function mobileFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null; locale?: string; timeoutMs?: number } = {},
): Promise<T> {
  const { token, locale, timeoutMs = 10_000, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(locale ? { 'Accept-Language': locale } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (data as { localizedMessage?: string; message?: string }).localizedMessage ??
        (data as { message?: string }).message ??
        'Request failed';
      throw new Error(msg);
    }
    return data as T;
  } catch (err) {
    if (err instanceof Error && (err.name === 'AbortError' || err.message.includes('Network'))) {
      throw new NetworkUnavailableError(err.message);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
