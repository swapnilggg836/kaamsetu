import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode } from '@kaamsetu/shared';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';

type GeoJsonPolygon = {
  type: 'Polygon';
  coordinates: number[][][];
};

type GeoJsonMultiPolygon = {
  type: 'MultiPolygon';
  coordinates: number[][][][];
};

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(lng: number, lat: number, rings: number[][][]): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) {
    return false;
  }
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) {
      return false;
    }
  }
  return true;
}

export function isPointInsideBoundary(lat: number, lng: number, geojson: unknown): boolean {
  if (!geojson || typeof geojson !== 'object') {
    return true; // No verified boundary polygon loaded yet
  }
  const poly = geojson as Partial<GeoJsonPolygon | GeoJsonMultiPolygon>;
  if (poly.type === 'Polygon' && Array.isArray(poly.coordinates)) {
    return pointInPolygon(lng, lat, poly.coordinates);
  }
  if (poly.type === 'MultiPolygon' && Array.isArray(poly.coordinates)) {
    return poly.coordinates.some((p) => pointInPolygon(lng, lat, p));
  }
  return true;
}

@Injectable()
export class ServiceAreaService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveConfig() {
    const area = await this.prisma.serviceArea.findFirst({
      where: { code: 'YEOLA_TALUKA', isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!area) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Service area not configured',
      );
    }

    return {
      id: area.id,
      code: area.code,
      name: area.name,
      taluka: area.taluka,
      district: area.district,
      state: area.state,
      source: area.source,
      boundaryVersion: area.boundaryVersion,
      effectiveDate: area.effectiveDate,
      isPlaceholder: area.isPlaceholder,
      hasPolygonBoundary: Boolean(area.boundaryGeojson),
    };
  }

  async listVillages(query?: string) {
    const q = query?.trim();
    const villages = await this.prisma.village.findMany({
      where: {
        isActive: true,
        serviceArea: {
          code: 'YEOLA_TALUKA',
          isActive: true,
        },
        ...(q
          ? {
              OR: [
                { canonicalName: { contains: q, mode: 'insensitive' } },
                { marathiName: { contains: q, mode: 'insensitive' } },
                { hindiName: { contains: q, mode: 'insensitive' } },
                { pincode: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { canonicalName: 'asc' },
      take: 200,
    });

    return villages.map((v) => ({
      id: v.id,
      canonicalName: v.canonicalName,
      marathiName: v.marathiName,
      hindiName: v.hindiName,
      aliases: v.aliases,
      pincode: v.pincode,
      isPlaceholder: v.isPlaceholder,
    }));
  }

  /**
   * Server-side enforcement restricting all businesses and jobs to Yeola Taluka, Nashik.
   */
  async validateYeolaLocation(input: {
    villageId: string;
    taluka?: string;
    district?: string;
    state?: string;
    lat?: number;
    lng?: number;
  }) {
    if (input.taluka && input.taluka.trim().toLowerCase() !== 'yeola') {
      throw new AppException(
        ErrorCode.OUT_OF_SERVICE_AREA,
        HttpStatus.BAD_REQUEST,
        'Only Yeola Taluka is permitted',
      );
    }
    if (input.district && input.district.trim().toLowerCase() !== 'nashik') {
      throw new AppException(
        ErrorCode.OUT_OF_SERVICE_AREA,
        HttpStatus.BAD_REQUEST,
        'Only Nashik district (Yeola Taluka) is permitted',
      );
    }
    if (input.state && input.state.trim().toLowerCase() !== 'maharashtra') {
      throw new AppException(
        ErrorCode.OUT_OF_SERVICE_AREA,
        HttpStatus.BAD_REQUEST,
        'Only Maharashtra (Yeola Taluka) is permitted',
      );
    }

    const village = await this.prisma.village.findUnique({
      where: { id: input.villageId },
      include: { serviceArea: true },
    });

    if (
      !village ||
      !village.isActive ||
      !village.serviceArea.isActive ||
      village.serviceArea.code !== 'YEOLA_TALUKA'
    ) {
      throw new AppException(
        ErrorCode.OUT_OF_SERVICE_AREA,
        HttpStatus.BAD_REQUEST,
        'Selected village is outside the active Yeola Taluka service area',
      );
    }

    if (input.lat !== undefined && input.lng !== undefined && village.serviceArea.boundaryGeojson) {
      const inside = isPointInsideBoundary(
        input.lat,
        input.lng,
        village.serviceArea.boundaryGeojson,
      );
      if (!inside) {
        throw new AppException(
          ErrorCode.OUT_OF_SERVICE_AREA,
          HttpStatus.BAD_REQUEST,
          'Map coordinates fall outside the verified Yeola Taluka boundary',
        );
      }
    }

    return {
      valid: true,
      villageId: village.id,
      serviceAreaId: village.serviceAreaId,
      isPlaceholder: village.isPlaceholder,
    };
  }
}
