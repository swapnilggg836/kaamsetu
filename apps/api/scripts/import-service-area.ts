/**
 * Verified Yeola Taluka Service Area & Village Importer
 *
 * Usage:
 *   npx tsx scripts/import-service-area.ts --file path/to/yeola-verified.json
 *
 * Expected JSON format:
 * {
 *   "code": "YEOLA_TALUKA",
 *   "name": "Yeola Taluka",
 *   "taluka": "Yeola",
 *   "district": "Nashik",
 *   "state": "Maharashtra",
 *   "source": "Maharashtra Remote Sensing / Census / Revenue Dataset",
 *   "boundaryVersion": "2026.1",
 *   "effectiveDate": "2026-12-22",
 *   "boundaryGeojson": { "type": "Polygon", "coordinates": [...] },
 *   "villages": [
 *     {
 *       "canonicalName": "...",
 *       "marathiName": "...",
 *       "hindiName": "...",
 *       "aliases": ["..."],
 *       "pincode": "423401",
 *       "centroidLat": 20.04,
 *       "centroidLng": 74.48
 *     }
 *   ]
 * }
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';

const importVillageSchema = z.object({
  canonicalName: z.string().trim().min(2).max(120),
  marathiName: z.string().trim().min(1).max(120).optional(),
  hindiName: z.string().trim().min(1).max(120).optional(),
  aliases: z.array(z.string().trim().min(1)).default([]),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
  centroidLat: z.number().min(18).max(22).optional(),
  centroidLng: z.number().min(72).max(76).optional(),
});

const importPayloadSchema = z.object({
  code: z.literal('YEOLA_TALUKA'),
  name: z.string().trim().min(2),
  taluka: z
    .string()
    .trim()
    .refine((v) => v.toLowerCase() === 'yeola', {
      message: 'Taluka must be Yeola',
    }),
  district: z
    .string()
    .trim()
    .refine((v) => v.toLowerCase() === 'nashik', {
      message: 'District must be Nashik',
    }),
  state: z
    .string()
    .trim()
    .refine((v) => v.toLowerCase() === 'maharashtra', {
      message: 'State must be Maharashtra',
    }),
  source: z.string().trim().min(3),
  boundaryVersion: z.string().trim().min(1),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  boundaryGeojson: z.record(z.unknown()).optional(),
  villages: z.array(importVillageSchema).min(1),
});

async function run() {
  const fileArgIndex = process.argv.indexOf('--file');
  if (fileArgIndex === -1 || !process.argv[fileArgIndex + 1]) {
    console.error('Usage: npx tsx scripts/import-service-area.ts --file <verified-dataset.json>');
    process.exit(1);
  }

  const filePath = path.resolve(process.cwd(), process.argv[fileArgIndex + 1]);
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  const parsed = importPayloadSchema.parse(raw);

  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(async (tx) => {
      // Deactivate previous service area versions and placeholder villages when importing verified data
      await tx.serviceArea.updateMany({
        where: { code: parsed.code, isActive: true },
        data: { isActive: false },
      });

      const area = await tx.serviceArea.upsert({
        where: {
          code_boundaryVersion: {
            code: parsed.code,
            boundaryVersion: parsed.boundaryVersion,
          },
        },
        update: {
          name: parsed.name,
          taluka: parsed.taluka,
          district: parsed.district,
          state: parsed.state,
          source: parsed.source,
          effectiveDate: new Date(parsed.effectiveDate),
          boundaryGeojson: parsed.boundaryGeojson as Prisma.InputJsonValue | undefined,
          isPlaceholder: false,
          isActive: true,
        },
        create: {
          code: parsed.code,
          name: parsed.name,
          taluka: parsed.taluka,
          district: parsed.district,
          state: parsed.state,
          source: parsed.source,
          boundaryVersion: parsed.boundaryVersion,
          effectiveDate: new Date(parsed.effectiveDate),
          boundaryGeojson: parsed.boundaryGeojson as Prisma.InputJsonValue | undefined,
          isPlaceholder: false,
          isActive: true,
        },
      });

      await tx.village.updateMany({
        where: { isPlaceholder: true },
        data: { isActive: false },
      });

      for (const v of parsed.villages) {
        await tx.village.create({
          data: {
            serviceAreaId: area.id,
            canonicalName: v.canonicalName,
            marathiName: v.marathiName,
            hindiName: v.hindiName,
            aliases: v.aliases,
            pincode: v.pincode,
            centroidLat: v.centroidLat,
            centroidLng: v.centroidLng,
            isPlaceholder: false,
            isActive: true,
          },
        });
      }

      console.log(
        `Imported verified Yeola service area (${parsed.boundaryVersion}) with ${parsed.villages.length} villages.`,
      );
    });
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('Failed to import verified service area:', err);
  process.exit(1);
});
