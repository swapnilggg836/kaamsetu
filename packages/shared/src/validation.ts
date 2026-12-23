import { z } from 'zod';
import {
  BusinessVerificationStatus,
  Locale,
  OtpPurpose,
  PaymentType,
  ReportStatus,
  ReportTargetType,
  SUPPORTED_LOCALES,
  UserRole,
  WorkMode,
} from './enums';

const INDIAN_TEN_DIGIT_MOBILE = /^[6-9]\d{9}$/;

/**
 * Normalizes an Indian mobile number into canonical E.164 format (+91XXXXXXXXXX).
 * Accepts 10 digits, 0-prefixed 11 digits, 91-prefixed 12 digits, or +91-prefixed input.
 */
export function normalizeIndianMobile(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, '');
  let tenDigits = cleaned;

  if (cleaned.startsWith('+91')) {
    tenDigits = cleaned.slice(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    tenDigits = cleaned.slice(2);
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    tenDigits = cleaned.slice(1);
  }

  if (!INDIAN_TEN_DIGIT_MOBILE.test(tenDigits)) {
    return null;
  }
  return `+91${tenDigits}`;
}

export function normalizeTaxonomyText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export const localeSchema = z.enum(SUPPORTED_LOCALES);

export const indianMobileSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeIndianMobile(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'INVALID_MOBILE',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const otpRequestSchema = z.object({
  mobile: indianMobileSchema,
  purpose: z.nativeEnum(OtpPurpose).default(OtpPurpose.LOGIN),
  preferredLanguage: localeSchema.optional(),
  deviceId: z.string().trim().min(3).max(128).optional(),
});

export type OtpRequestDto = z.infer<typeof otpRequestSchema>;

// Public registration only permits WORKER or BUSINESS_OWNER.
// Admin/staff roles can never be self-assigned by client input.
export const publicRegistrationRoleSchema = z.enum([UserRole.WORKER, UserRole.BUSINESS_OWNER]);

export const otpVerifySchema = z.object({
  mobile: indianMobileSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be 6 digits'),
  requestedRole: publicRegistrationRoleSchema.optional(),
  preferredLanguage: localeSchema.optional(),
  deviceInfo: z.string().trim().max(200).optional(),
});

export type OtpVerifyDto = z.infer<typeof otpVerifySchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});

export const mfaVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'TOTP code must be 6 digits'),
});

export const accountRecoveryRequestSchema = z.object({
  oldMobile: indianMobileSchema,
  newMobile: indianMobileSchema,
  notes: z.string().trim().min(5).max(500),
});

export const updateMeSchema = z.object({
  preferredLanguage: localeSchema.optional(),
});

export const categoryTranslationInputSchema = z.object({
  locale: localeSchema,
  displayName: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional(),
  needsNativeReview: z.boolean().default(true),
});

export const createCategorySchema = z.object({
  parentId: z.string().uuid().nullable().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  canonicalName: z.string().trim().min(2).max(120),
  iconKey: z.string().trim().min(1).max(64).default('briefcase'),
  sortOrder: z.number().int().min(0).max(10000).default(100),
  translations: z.array(categoryTranslationInputSchema).min(1),
});

export const updateCategorySchema = z.object({
  iconKey: z.string().trim().min(1).max(64).optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
  isActive: z.boolean().optional(),
  translations: z.array(categoryTranslationInputSchema).optional(),
});

export const createSynonymSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  locale: localeSchema,
  term: z.string().trim().min(1).max(120),
  canonicalGroup: z.string().trim().min(1).max(120),
  needsNativeReview: z.boolean().default(true),
});

export const createCategoryRequestSchema = z.object({
  requestedName: z.string().trim().min(2).max(120),
  parentCategoryId: z.string().uuid().nullable().optional(),
  contextNotes: z.string().trim().max(500).optional(),
});

export const locationValidationInputSchema = z.object({
  villageId: z.string().uuid(),
  taluka: z.string().trim().optional(),
  district: z.string().trim().optional(),
  state: z.string().trim().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export interface LocalizedText {
  locale: Locale;
  text: string;
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB for low-bandwidth safety

export const uploadUrlRequestSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_UPLOAD_BYTES),
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine((v) => !v.includes('..') && !v.includes('/') && !v.includes('\\'), {
      message: 'Invalid filename characters',
    })
    .optional(),
});

export const upsertWorkerProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  villageId: z.string().uuid(),
  skillCategoryIds: z.array(z.string().uuid()).max(20).default([]),
  experienceLevel: z.enum(['FRESHER', 'EXPERIENCED']).default('FRESHER'),
  availabilityStatus: z.enum(['AVAILABLE', 'BUSY', 'INACTIVE']).default('AVAILABLE'),
  isAdultConfirmed: z
    .boolean()
    .refine((val) => val === true, { message: 'Worker must be 18 years or older' }),
  photoKey: z.string().trim().max(255).nullable().optional(),
  sharePhoneConsent: z.boolean().default(false),
  shareWhatsappConsent: z.boolean().default(false),
});

export type UpsertWorkerProfileDto = z.infer<typeof upsertWorkerProfileSchema>;

export const createBusinessLocationSchema = z.object({
  branchName: z.string().trim().min(2).max(100).default('Main Branch'),
  isPrimary: z.boolean().default(false),
  villageId: z.string().uuid(),
  addressLine: z.string().trim().min(4).max(240),
  landmark: z.string().trim().max(120).optional(),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'PIN code must be 6 digits')
    .optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  visibilityMode: z.enum(['FULL', 'LOCALITY_ONLY']).default('LOCALITY_ONLY'),
  taluka: z.string().trim().optional(),
  district: z.string().trim().optional(),
  state: z.string().trim().optional(),
});

export const updateBusinessLocationSchema = createBusinessLocationSchema.partial();

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2).max(140),
  businessType: z.string().trim().min(2).max(80),
  primaryCategoryId: z.string().uuid(),
  description: z.string().trim().max(600).optional(),
  gstNumber: z.string().trim().max(20).optional(),
  photoKey: z.string().trim().max(255).optional(),
  contactPhone: indianMobileSchema.optional(),
  contactWhatsapp: indianMobileSchema.optional(),
  primaryLocation: createBusinessLocationSchema.omit({ isPrimary: true }),
});

export type CreateBusinessDto = z.infer<typeof createBusinessSchema>;

export const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  businessType: z.string().trim().min(2).max(80).optional(),
  primaryCategoryId: z.string().uuid().optional(),
  description: z.string().trim().max(600).optional(),
  gstNumber: z.string().trim().max(20).nullable().optional(),
  photoKey: z.string().trim().max(255).nullable().optional(),
  contactPhone: indianMobileSchema.nullable().optional(),
  contactWhatsapp: indianMobileSchema.nullable().optional(),
});

export const businessVerificationDecisionSchema = z.object({
  action: z.enum(['VERIFY', 'REJECT', 'REQUEST_CORRECTION', 'SUSPEND', 'REINSTATE']),
  reason: z.string().trim().min(3).max(500),
  correctionNotes: z.string().trim().max(500).optional(),
});

export const createJobSchema = z
  .object({
    businessLocationId: z.string().uuid(),
    categoryId: z.string().uuid(),
    subcategoryId: z.string().uuid().nullable().optional(),
    villageId: z.string().uuid().optional(),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(2000),
    instructionAudioKey: z.string().trim().max(255).nullable().optional(),
    workerCount: z.number().int().min(1).max(500),
    paymentType: z.nativeEnum(PaymentType),
    rateAmount: z.number().positive().max(1000000),
    paymentUnit: z.string().trim().min(1).max(60),
    workMode: z.nativeEnum(WorkMode).default(WorkMode.ONSITE),
    startDate: z.string().datetime().nullable().optional(),
    deadlineAt: z.string().datetime().nullable().optional(),
    shiftDetails: z.string().trim().max(200).optional(),
    contactModes: z
      .array(z.enum(['PHONE', 'WHATSAPP']))
      .min(1)
      .default(['PHONE', 'WHATSAPP']),
    publishNow: z.boolean().default(true),
    confirmDuplicate: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadlineAt) {
        return new Date(data.deadlineAt) >= new Date(data.startDate);
      }
      return true;
    },
    { message: 'Deadline must be on or after start date', path: ['deadlineAt'] },
  );

export type CreateJobDto = z.infer<typeof createJobSchema>;

export const updateJobSchema = z
  .object({
    businessLocationId: z.string().uuid().optional(),
    categoryId: z.string().uuid().optional(),
    subcategoryId: z.string().uuid().nullable().optional(),
    villageId: z.string().uuid().optional(),
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    instructionAudioKey: z.string().trim().max(255).nullable().optional(),
    workerCount: z.number().int().min(1).max(500).optional(),
    paymentType: z.nativeEnum(PaymentType).optional(),
    rateAmount: z.number().positive().max(1000000).optional(),
    paymentUnit: z.string().trim().min(1).max(60).optional(),
    workMode: z.nativeEnum(WorkMode).optional(),
    startDate: z.string().datetime().nullable().optional(),
    deadlineAt: z.string().datetime().nullable().optional(),
    shiftDetails: z.string().trim().max(200).nullable().optional(),
    contactModes: z
      .array(z.enum(['PHONE', 'WHATSAPP']))
      .min(1)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadlineAt) {
        return new Date(data.deadlineAt) >= new Date(data.startDate);
      }
      return true;
    },
    { message: 'Deadline must be on or after start date', path: ['deadlineAt'] },
  );

export const searchJobsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  subcategoryId: z.string().uuid().optional(),
  villageId: z.string().uuid().optional(),
  paymentType: z.nativeEnum(PaymentType).optional(),
  workMode: z.nativeEnum(WorkMode).optional(),
  postedAfter: z.string().datetime().optional(),
  locale: localeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type SearchJobsQueryDto = z.infer<typeof searchJobsQuerySchema>;

export const verificationQueueQuerySchema = z.object({
  status: z.nativeEnum(BusinessVerificationStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const applyJobSchema = z.object({
  workerContactConsent: z.boolean().default(true),
});

export type ApplyJobDto = z.infer<typeof applyJobSchema>;

export const applicationDecisionSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT', 'CANCEL_ACCEPTANCE']),
  ownerContactConsent: z.boolean().default(true),
  reasonCode: z.string().trim().max(64).optional(),
  publicNote: z.string().trim().max(300).optional(),
});

export type ApplicationDecisionDto = z.infer<typeof applicationDecisionSchema>;

export const withdrawApplicationSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

export const adminApplicationCorrectionSchema = z.object({
  targetStatus: z.enum(['PENDING', 'ACCEPTED']),
  reason: z.string().trim().min(5).max(400),
});

export const listBusinessApplicationsQuerySchema = z.object({
  jobId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const notificationPrefsSchema = z.object({
  pushEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  jobUpdatesEnabled: z.boolean().optional(),
});

export const deviceTokenSchema = z.object({
  platform: z.enum(['ANDROID', 'IOS', 'WEB']),
  fcmToken: z.string().trim().min(10).max(512),
});

export const blockUserSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

export const adminCreateVillageSchema = z.object({
  canonicalName: z.string().trim().min(2).max(120),
  marathiName: z.string().trim().max(120).nullable().optional(),
  hindiName: z.string().trim().max(120).nullable().optional(),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'PIN code must be 6 digits')
    .nullable()
    .optional(),
  aliases: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  isPlaceholder: z.boolean().default(false),
});

export const adminUpdateVillageSchema = adminCreateVillageSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createReportSchema = z.object({
  targetType: z.nativeEnum(ReportTargetType),
  targetId: z.string().uuid(),
  category: z.string().trim().min(2).max(80),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  description: z.string().trim().min(5).max(1000),
  evidenceKeys: z.array(z.string().trim().max(255)).max(5).default([]),
});

export type CreateReportDto = z.infer<typeof createReportSchema>;

export const updateReportAdminSchema = z.object({
  status: z.nativeEnum(ReportStatus),
  assignedAdminId: z.string().uuid().nullable().optional(),
  resolutionNote: z.string().trim().max(500).optional(),
});

export const listReportsQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const assistedWorkerRegistrationSchema = z.object({
  mobile: indianMobileSchema,
  displayName: z.string().trim().min(2).max(100),
  villageId: z.string().uuid(),
  skillCategoryIds: z.array(z.string().uuid()).max(20).default([]),
  preferredLanguage: localeSchema.default('mr'),
});

export const businessAppealSchema = z.object({
  reason: z.string().trim().min(10).max(600),
});

export const accountDeletionRequestSchema = z.object({
  reason: z.string().trim().max(400).optional(),
});
