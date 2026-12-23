import { Global, Module } from '@nestjs/common';
import { GEOCODING_PROVIDER, OTP_PROVIDER, PUSH_PROVIDER, STORAGE_PROVIDER } from './interfaces';
import {
  MockGeocodingProvider,
  MockOtpProvider,
  MockPushProvider,
  MockStorageProvider,
} from './mock-providers';

@Global()
@Module({
  providers: [
    MockOtpProvider,
    { provide: OTP_PROVIDER, useExisting: MockOtpProvider },
    { provide: PUSH_PROVIDER, useClass: MockPushProvider },
    { provide: STORAGE_PROVIDER, useClass: MockStorageProvider },
    { provide: GEOCODING_PROVIDER, useClass: MockGeocodingProvider },
  ],
  exports: [MockOtpProvider, OTP_PROVIDER, PUSH_PROVIDER, STORAGE_PROVIDER, GEOCODING_PROVIDER],
})
export class ProvidersModule {}
