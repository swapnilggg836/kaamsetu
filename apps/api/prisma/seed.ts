import {
  ApplicationStatus,
  BusinessVerificationStatus,
  JobStatus,
  PaymentType,
  PrismaClient,
  UserRole,
  WorkMode,
} from '@prisma/client';
import { normalizeTaxonomyText } from '@kaamsetu/shared';

const prisma = new PrismaClient();

async function main() {
  const isProd = process.env.NODE_ENV === 'production';

  // 1. Placeholder Service Area & Villages (NEVER invent real Yeola village names or coordinates)
  const serviceArea = await prisma.serviceArea.upsert({
    where: {
      code_boundaryVersion: {
        code: 'YEOLA_TALUKA',
        boundaryVersion: '0.0.0-placeholder',
      },
    },
    update: {},
    create: {
      code: 'YEOLA_TALUKA',
      name: 'Yeola Taluka (PLACEHOLDER - Import Verified Dataset)',
      taluka: 'Yeola',
      district: 'Nashik',
      state: 'Maharashtra',
      source: 'PLACEHOLDER_DEV_ONLY',
      boundaryVersion: '0.0.0-placeholder',
      effectiveDate: new Date('2026-01-01'),
      boundaryGeojson: undefined,
      isPlaceholder: true,
      isActive: true,
    },
  });

  const placeholderVillages = [
    {
      canonicalName: 'PLACEHOLDER_LOCALITY_01',
      marathiName: 'नमुना ठिकाण ०१ (अधिकृत यादी आयात करा)',
      hindiName: 'नमूना स्थान ०१ (सत्यापित सूची आयात करें)',
      aliases: ['placeholder-1'],
      pincode: null,
    },
    {
      canonicalName: 'PLACEHOLDER_LOCALITY_02',
      marathiName: 'नमुना ठिकाण ०२ (अधिकृत यादी आयात करा)',
      hindiName: 'नमूना स्थान ०२ (सत्यापित सूची आयात करें)',
      aliases: ['placeholder-2'],
      pincode: null,
    },
    {
      canonicalName: 'PLACEHOLDER_LOCALITY_03',
      marathiName: 'नमुना ठिकाण ०३ (अधिकृत यादी आयात करा)',
      hindiName: 'नमूना स्थान ०३ (सत्यापित सूची आयात करें)',
      aliases: ['placeholder-3'],
      pincode: null,
    },
  ];

  for (const v of placeholderVillages) {
    const existing = await prisma.village.findFirst({
      where: { serviceAreaId: serviceArea.id, canonicalName: v.canonicalName },
    });
    if (!existing) {
      await prisma.village.create({
        data: {
          serviceAreaId: serviceArea.id,
          canonicalName: v.canonicalName,
          marathiName: v.marathiName,
          hindiName: v.hindiName,
          aliases: v.aliases,
          pincode: v.pincode,
          centroidLat: null,
          centroidLng: null,
          isPlaceholder: true,
          isActive: true,
        },
      });
    }
  }

  // 2. Dynamic Categories (Section 6 taxonomy; Marathi/Hindi flagged needsNativeReview=true)
  const taxonomy = [
    {
      slug: 'saree-textile-work',
      canonicalName: 'Saree & Textile Work',
      iconKey: 'shirt',
      sortOrder: 10,
      translations: [
        { locale: 'en', displayName: 'Saree & Textile Work', needsNativeReview: false },
        { locale: 'mr', displayName: 'साडी व वस्त्र काम', needsNativeReview: true },
        { locale: 'hi', displayName: 'साड़ी एवं वस्त्र कार्य', needsNativeReview: true },
      ],
      children: [
        {
          slug: 'paithani-assembling',
          canonicalName: 'Paithani Saree Assembling',
          iconKey: 'sparkles',
          sortOrder: 11,
          translations: [
            { locale: 'en', displayName: 'Paithani Saree Assembling', needsNativeReview: false },
            { locale: 'mr', displayName: 'पैठणी साडी असेंबलिंग', needsNativeReview: true },
            { locale: 'hi', displayName: 'पैठणी साड़ी असेंबलिंग', needsNativeReview: true },
          ],
        },
        {
          slug: 'saree-finishing-folding',
          canonicalName: 'Finishing & Folding',
          iconKey: 'layers',
          sortOrder: 12,
          translations: [
            { locale: 'en', displayName: 'Finishing & Folding', needsNativeReview: false },
            { locale: 'mr', displayName: 'फिनिशिंग व घडी काम', needsNativeReview: true },
            { locale: 'hi', displayName: 'फिनिशिंग और तह करना', needsNativeReview: true },
          ],
        },
        {
          slug: 'saree-packing',
          canonicalName: 'Saree Packing',
          iconKey: 'package',
          sortOrder: 13,
          translations: [
            { locale: 'en', displayName: 'Saree Packing', needsNativeReview: false },
            { locale: 'mr', displayName: 'साडी पॅकिंग', needsNativeReview: true },
            { locale: 'hi', displayName: 'साड़ी पैकिंग', needsNativeReview: true },
          ],
        },
        {
          slug: 'textile-quality-checking',
          canonicalName: 'Quality Checking & Textile Helper',
          iconKey: 'check-circle',
          sortOrder: 14,
          translations: [
            {
              locale: 'en',
              displayName: 'Quality Checking & Textile Helper',
              needsNativeReview: false,
            },
            { locale: 'mr', displayName: 'गुणवत्ता तपासणी व मदतनीस', needsNativeReview: true },
            { locale: 'hi', displayName: 'गुणवत्ता जांच एवं सहायक', needsNativeReview: true },
          ],
        },
      ],
    },
    {
      slug: 'shop-small-business-work',
      canonicalName: 'Shop & Small Business Work',
      iconKey: 'store',
      sortOrder: 20,
      translations: [
        { locale: 'en', displayName: 'Shop & Small Business Work', needsNativeReview: false },
        { locale: 'mr', displayName: 'दुकान व लघु व्यवसाय काम', needsNativeReview: true },
        { locale: 'hi', displayName: 'दुकान एवं लघु व्यवसाय कार्य', needsNativeReview: true },
      ],
      children: [
        {
          slug: 'general-shop-helper',
          canonicalName: 'General Shop Helper',
          iconKey: 'shopping-bag',
          sortOrder: 21,
          translations: [
            { locale: 'en', displayName: 'General Shop Helper', needsNativeReview: false },
            { locale: 'mr', displayName: 'दुकान मदतनीस', needsNativeReview: true },
            { locale: 'hi', displayName: 'दुकान सहायक', needsNativeReview: true },
          ],
        },
        {
          slug: 'plastic-product-packing',
          canonicalName: 'Plastic Product Packing',
          iconKey: 'box',
          sortOrder: 22,
          translations: [
            { locale: 'en', displayName: 'Plastic Product Packing', needsNativeReview: false },
            { locale: 'mr', displayName: 'प्लास्टिक पॅकिंग', needsNativeReview: true },
            { locale: 'hi', displayName: 'प्लास्टिक पैकिंग', needsNativeReview: true },
          ],
        },
        {
          slug: 'metal-hardware-worker',
          canonicalName: 'Metal & Hardware Shop Worker',
          iconKey: 'wrench',
          sortOrder: 23,
          translations: [
            { locale: 'en', displayName: 'Metal & Hardware Shop Worker', needsNativeReview: false },
            { locale: 'mr', displayName: 'मेटल व हार्डवेअर काम', needsNativeReview: true },
            { locale: 'hi', displayName: 'मेटल एवं हार्डवेयर कार्य', needsNativeReview: true },
          ],
        },
        {
          slug: 'cleaning-loading-unloading',
          canonicalName: 'Cleaning, Loading & Unloading',
          iconKey: 'truck',
          sortOrder: 24,
          translations: [
            {
              locale: 'en',
              displayName: 'Cleaning, Loading & Unloading',
              needsNativeReview: false,
            },
            { locale: 'mr', displayName: 'स्वच्छता व माल चढ-उतार काम', needsNativeReview: true },
            { locale: 'hi', displayName: 'सफाई एवं लोडिंग-अनलोडिंग', needsNativeReview: true },
          ],
        },
      ],
    },
  ];

  for (const cat of taxonomy) {
    const parent = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: {
        slug: cat.slug,
        normalizedName: normalizeTaxonomyText(cat.canonicalName),
        iconKey: cat.iconKey,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });

    for (const tr of cat.translations) {
      await prisma.categoryTranslation.upsert({
        where: { categoryId_locale: { categoryId: parent.id, locale: tr.locale } },
        update: {},
        create: {
          categoryId: parent.id,
          locale: tr.locale,
          displayName: tr.displayName,
          needsNativeReview: tr.needsNativeReview,
        },
      });
    }

    for (const sub of cat.children) {
      const child = await prisma.category.upsert({
        where: { slug: sub.slug },
        update: {},
        create: {
          parentId: parent.id,
          slug: sub.slug,
          normalizedName: normalizeTaxonomyText(sub.canonicalName),
          iconKey: sub.iconKey,
          sortOrder: sub.sortOrder,
          isActive: true,
        },
      });

      for (const tr of sub.translations) {
        await prisma.categoryTranslation.upsert({
          where: { categoryId_locale: { categoryId: child.id, locale: tr.locale } },
          update: {},
          create: {
            categoryId: child.id,
            locale: tr.locale,
            displayName: tr.displayName,
            needsNativeReview: tr.needsNativeReview,
          },
        });
      }
    }
  }

  // English search synonym baseline; Marathi/Hindi packing synonyms from PDF p.4 extracted as boxes
  // so only marked placeholder/review entries are seeded until native review.
  const packingCat = await prisma.category.findUnique({ where: { slug: 'saree-packing' } });
  await prisma.searchSynonym.upsert({
    where: { locale_normalizedTerm: { locale: 'en', normalizedTerm: 'packing' } },
    update: {},
    create: {
      categoryId: packingCat?.id ?? null,
      locale: 'en',
      term: 'packing',
      normalizedTerm: 'packing',
      canonicalGroup: 'packing',
      needsNativeReview: false,
    },
  });

  // 3. Development-only demo dataset (NEVER seeded in production, clearly fake names, no real SMS)
  if (!isProd) {
    // Clean up legacy pre-refactor seed accounts and any owned entities safely
    const legacyMobiles = ['+919000000002', '+919000000003', '+919000000004'];
    const legacyUsers = await prisma.user.findMany({
      where: { mobile: { in: legacyMobiles } },
      select: { id: true },
    });
    const legacyUserIds = legacyUsers.map((u) => u.id);
    if (legacyUserIds.length > 0) {
      const legacyBusinesses = await prisma.business.findMany({
        where: { ownerUserId: { in: legacyUserIds } },
        select: { id: true },
      });
      const legacyBizIds = legacyBusinesses.map((b) => b.id);
      if (legacyBizIds.length > 0) {
        await prisma.application.deleteMany({
          where: { job: { businessId: { in: legacyBizIds } } },
        });
        await prisma.savedJob.deleteMany({ where: { job: { businessId: { in: legacyBizIds } } } });
        await prisma.jobRevision.deleteMany({
          where: { job: { businessId: { in: legacyBizIds } } },
        });
        await prisma.job.deleteMany({ where: { businessId: { in: legacyBizIds } } });
        await prisma.businessLocation.deleteMany({ where: { businessId: { in: legacyBizIds } } });
        await prisma.business.deleteMany({ where: { id: { in: legacyBizIds } } });
      }
      await prisma.user.deleteMany({ where: { id: { in: legacyUserIds } } });
    }

    const adminMobile = '+919000000001';
    const adminUser = await prisma.user.upsert({
      where: { mobile: adminMobile },
      update: { role: UserRole.ADMIN },
      create: {
        mobile: adminMobile,
        role: UserRole.ADMIN,
        preferredLanguage: 'mr',
        mfaEnabled: false,
      },
    });

    const allVillages = await prisma.village.findMany({
      where: { serviceAreaId: serviceArea.id, isActive: true },
      orderBy: { canonicalName: 'asc' },
    });
    const leafCategories = await prisma.category.findMany({
      where: { parentId: { not: null }, isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    // 5 Demo Shops (3 verified + 2 pending)
    const demoShops = [
      {
        mobile: '+919000000101',
        name: 'Demo Shop 01 - Sample Saree Packing Hub',
        type: 'Textile Packing',
        status: BusinessVerificationStatus.VERIFIED,
      },
      {
        mobile: '+919000000102',
        name: 'Demo Shop 02 - Sample Kirana & Traders',
        type: 'Retail Shop',
        status: BusinessVerificationStatus.VERIFIED,
      },
      {
        mobile: '+919000000103',
        name: 'Demo Shop 03 - Sample Paithani Unit',
        type: 'Saree Finishing',
        status: BusinessVerificationStatus.VERIFIED,
      },
      {
        mobile: '+919000000104',
        name: 'Demo Shop 04 - Sample Plastic Works',
        type: 'Plastic Packing',
        status: BusinessVerificationStatus.PENDING,
      },
      {
        mobile: '+919000000105',
        name: 'Demo Shop 05 - Sample Metal Traders',
        type: 'Hardware Shop',
        status: BusinessVerificationStatus.PENDING,
      },
    ];

    const createdShops: Array<{
      id: string;
      status: BusinessVerificationStatus;
      locationId: string;
      villageId: string;
      primaryCategoryId: string;
    }> = [];

    for (let i = 0; i < demoShops.length; i++) {
      const s = demoShops[i];
      const ownerUser = await prisma.user.upsert({
        where: { mobile: s.mobile },
        update: { role: UserRole.BUSINESS_OWNER },
        create: {
          mobile: s.mobile,
          role: UserRole.BUSINESS_OWNER,
          preferredLanguage: 'mr',
          mfaEnabled: false,
        },
      });
      const village = allVillages[i % allVillages.length];
      const cat = leafCategories[i % leafCategories.length];

      let biz = await prisma.business.findFirst({
        where: { ownerUserId: ownerUser.id },
        include: { locations: true },
      });
      if (!biz) {
        biz = await prisma.business.create({
          data: {
            ownerUserId: ownerUser.id,
            name: s.name,
            businessType: s.type,
            primaryCategoryId: cat.id,
            description: `Demo shop profile for testing (${s.status}).`,
            contactPhone: s.mobile,
            contactWhatsapp: s.mobile,
            verificationStatus: s.status,
            verifiedBy: s.status === BusinessVerificationStatus.VERIFIED ? adminUser.id : null,
            verifiedAt: s.status === BusinessVerificationStatus.VERIFIED ? new Date() : null,
            locations: {
              create: {
                branchName: 'Main Shop (Demo)',
                isPrimary: true,
                villageId: village.id,
                addressLine: 'Demo Market Road (Placeholder Locality)',
                visibilityMode: 'APPROXIMATE',
                verificationStatus: s.status,
              },
            },
          },
          include: { locations: true },
        });
      }
      createdShops.push({
        id: biz.id,
        status: biz.verificationStatus,
        locationId: biz.locations[0].id,
        villageId: village.id,
        primaryCategoryId: cat.id,
      });
    }

    // 10 Demo Workers (all 18+ confirmed)
    const demoWorkerProfiles: Array<{ id: string; userId: string }> = [];
    for (let i = 1; i <= 10; i++) {
      const numStr = String(i).padStart(2, '0');
      const mobile = `+9190000002${numStr}`;
      const workerUser = await prisma.user.upsert({
        where: { mobile },
        update: { role: UserRole.WORKER },
        create: {
          mobile,
          role: UserRole.WORKER,
          preferredLanguage: i % 3 === 0 ? 'hi' : 'mr',
          mfaEnabled: false,
        },
      });
      const village = allVillages[i % allVillages.length];
      const skillCat = leafCategories[i % leafCategories.length];

      const wp = await prisma.workerProfile.upsert({
        where: { userId: workerUser.id },
        update: {
          isAdultConfirmed: true,
          sharePhoneConsent: true,
          shareWhatsappConsent: true,
        },
        create: {
          userId: workerUser.id,
          displayName: `Demo Worker ${numStr}`,
          villageId: village.id,
          experienceLevel: i % 2 === 0 ? 'EXPERIENCED' : 'FRESHER',
          availabilityStatus: 'AVAILABLE',
          isAdultConfirmed: true,
          sharePhoneConsent: true,
          shareWhatsappConsent: true,
          profileCompletedAt: new Date(),
          lastReviewedAt: new Date(),
        },
      });
      await prisma.workerSkill.upsert({
        where: { workerId_categoryId: { workerId: wp.id, categoryId: skillCat.id } },
        update: {},
        create: { workerId: wp.id, categoryId: skillCat.id },
      });
      demoWorkerProfiles.push({ id: wp.id, userId: workerUser.id });
    }

    // 20 Demo Jobs across the 3 verified shops (deterministic IDs so re-seeding stays idempotent)
    const verifiedShops = createdShops.filter(
      (s) => s.status === BusinessVerificationStatus.VERIFIED,
    );
    const jobSamples = [
      'Saree Packing Batch',
      'Paithani Tassel & Fold',
      'Shop Counter Helper',
      'Stock Checking Assistant',
      'Cloth Bales Folding',
      'Plastic Pouch Sealing',
      'Quality Inspection Helper',
      'Parcel Wrapping Work',
      'Store Cleaning & Display',
      'Saree Labelling & Ironing',
    ];
    const demoJobs: Array<{ id: string }> = [];
    for (let j = 1; j <= 20; j++) {
      const id = `20000000-0000-4000-8000-${String(j).padStart(12, '0')}`;
      const shop = verifiedShops[(j - 1) % verifiedShops.length];
      const subCat = leafCategories[(j - 1) % leafCategories.length];
      const paymentType = j % 3 === 0 ? PaymentType.DAILY : PaymentType.PER_PIECE;
      const rateAmount =
        paymentType === PaymentType.DAILY ? 350 + (j % 4) * 50 : 150 + (j % 5) * 20;
      const paymentUnit = paymentType === PaymentType.DAILY ? 'day' : '100 sarees';
      const title = `Demo Job ${String(j).padStart(2, '0')} - ${jobSamples[(j - 1) % jobSamples.length]}`;

      const job = await prisma.job.upsert({
        where: { id },
        update: {},
        create: {
          id,
          businessId: shop.id,
          businessLocationId: shop.locationId,
          categoryId: subCat.parentId ?? subCat.id,
          subcategoryId: subCat.id,
          villageId: shop.villageId,
          title,
          description: `Demo job description #${j} for Yeola Taluka testing. Shift timing: 9 AM to 6 PM.`,
          workerCount: 3,
          acceptedCount: 0,
          paymentType,
          rateAmount,
          paymentUnit,
          workMode: j % 5 === 0 ? WorkMode.REMOTE : WorkMode.ONSITE,
          shiftDetails: '09:00 - 18:00',
          contactModes: ['PHONE', 'WHATSAPP'],
          status: JobStatus.ACTIVE,
          publishedAt: new Date(Date.now() - j * 3_600_000),
          deadlineAt: new Date(Date.now() + 30 * 86_400_000),
        },
      });
      demoJobs.push({ id: job.id });
    }

    // 25 Demo Applications across the 20 jobs & 10 workers
    const appStatuses: ApplicationStatus[] = [
      ApplicationStatus.PENDING,
      ApplicationStatus.PENDING,
      ApplicationStatus.ACCEPTED,
      ApplicationStatus.PENDING,
      ApplicationStatus.REJECTED,
    ];
    for (let a = 0; a < 25; a++) {
      const job = demoJobs[a % demoJobs.length];
      const worker = demoWorkerProfiles[Math.floor(a / 3) % demoWorkerProfiles.length];
      const status = appStatuses[a % appStatuses.length];
      const existingApp = await prisma.application.findUnique({
        where: { jobId_workerId: { jobId: job.id, workerId: worker.id } },
      });
      if (!existingApp) {
        await prisma.application.create({
          data: {
            jobId: job.id,
            workerId: worker.id,
            jobVersionApplied: 1,
            status,
            workerContactConsent: true,
            ownerContactConsent: status === ApplicationStatus.ACCEPTED,
            decidedBy: status !== ApplicationStatus.PENDING ? adminUser.id : null,
            decidedAt: status !== ApplicationStatus.PENDING ? new Date() : null,
            withdrawnAt: status === ApplicationStatus.WITHDRAWN ? new Date() : null,
          },
        });
      }
    }

    // Sync acceptedCount on demo jobs to match seeded ACCEPTED applications
    for (const job of demoJobs) {
      const acceptedCount = await prisma.application.count({
        where: { jobId: job.id, status: ApplicationStatus.ACCEPTED },
      });
      await prisma.job.update({
        where: { id: job.id },
        data: { acceptedCount },
      });
    }

    console.log(
      [
        'Seeded DEV demo data (no real SMS):',
        '  Admin:  +919000000001',
        '  Owners: +919000000101 .. +919000000105 (3 VERIFIED, 2 PENDING)',
        '  Workers:+919000000201 .. +919000000210 (10 workers, 18+ confirmed)',
        '  Jobs:   20 active jobs across verified shops',
        '  Apps:   25 applications (PENDING, ACCEPTED, REJECTED)',
      ].join('\n'),
    );
  }

  console.log('Seed completed.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
