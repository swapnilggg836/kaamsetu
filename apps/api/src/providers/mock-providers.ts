import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  GeocodingProvider,
  OtpProvider,
  OtpSendParams,
  OtpSendResult,
  PushProvider,
  PushSendParams,
  StorageProvider,
} from './interfaces';

@Injectable()
export class MockOtpProvider implements OtpProvider {
  private readonly logger = new Logger(MockOtpProvider.name);
  public readonly sentHistory: Array<OtpSendParams & { messageId: string; sentAt: Date }> = [];

  async sendOtp(params: OtpSendParams): Promise<OtpSendResult> {
    const messageId = `mock-otp-${randomUUID()}`;
    this.sentHistory.push({ ...params, messageId, sentAt: new Date() });
    if (process.env.NODE_ENV !== 'test') {
      // Dev-only local testing log; never use mock provider in production
      this.logger.log(
        `[MOCK OTP] mobile=${params.mobile} purpose=${params.purpose} otp=${params.otp}`,
      );
    }
    return {
      provider: 'mock',
      messageId,
      accepted: true,
    };
  }
}

@Injectable()
export class MockPushProvider implements PushProvider {
  async sendPush(params: PushSendParams): Promise<{ sentCount: number }> {
    return { sentCount: params.tokens.length };
  }
}

@Injectable()
export class MockStorageProvider implements StorageProvider {
  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<{ uploadUrl: string; objectKey: string; expiresInSeconds: number }> {
    return {
      uploadUrl: `https://mock-storage.local/upload/${encodeURIComponent(params.key)}`,
      objectKey: params.key,
      expiresInSeconds: 300,
    };
  }

  async createSignedReadUrl(key: string): Promise<string> {
    return `https://mock-storage.local/read/${encodeURIComponent(key)}`;
  }
}

@Injectable()
export class MockGeocodingProvider implements GeocodingProvider {
  async geocodeLocality(): Promise<{ lat: number; lng: number; confidence: number } | null> {
    // Returns null intentionally so tests/dev do not invent coordinates
    return null;
  }
}
