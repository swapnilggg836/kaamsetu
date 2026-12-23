export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface ApiCategoryItem {
  id: string;
  slug: string;
  iconKey: string;
  displayName: string;
  description: string | null;
  isActive: boolean;
  needsNativeReview: boolean;
  children: ApiCategoryItem[];
}

export interface ApiVillageItem {
  id: string;
  canonicalName: string;
  marathiName: string | null;
  hindiName: string | null;
  pincode: string | null;
  isPlaceholder: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string; locale?: string; timeoutMs?: number } = {},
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

    const rawText = await res.text();
    let data: unknown = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }
    }
    if (!res.ok) {
      const errObj = (data && typeof data === 'object' ? data : {}) as {
        localizedMessage?: string;
        message?: string;
      };
      const errMessage = errObj.localizedMessage ?? errObj.message ?? 'Request failed';
      throw new ApiError(errMessage, res.status);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
