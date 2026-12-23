export interface OtpSendParams {
  mobile: string;
  otp: string;
  locale: string;
  purpose: string;
}

export interface OtpSendResult {
  provider: string;
  messageId: string;
  accepted: boolean;
}

export interface OtpProvider {
  sendOtp(params: OtpSendParams): Promise<OtpSendResult>;
}

export interface PushSendParams {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushProvider {
  sendPush(params: PushSendParams): Promise<{ sentCount: number }>;
}

export interface StorageProvider {
  createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<{ uploadUrl: string; objectKey: string; expiresInSeconds: number }>;
  createSignedReadUrl(key: string): Promise<string>;
}

export interface GeocodingProvider {
  geocodeLocality(query: string): Promise<{ lat: number; lng: number; confidence: number } | null>;
}

export const OTP_PROVIDER = Symbol('OTP_PROVIDER');
export const PUSH_PROVIDER = Symbol('PUSH_PROVIDER');
export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');
