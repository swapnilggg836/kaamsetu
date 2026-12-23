import { ErrorCode } from '@kaamsetu/shared';
import { ServiceAreaService } from '../service-area/service-area.service';

describe('ServiceAreaService (Yeola Taluka server-side restriction)', () => {
  const yeolaArea = {
    id: 'area-yeola',
    code: 'YEOLA_TALUKA',
    name: 'Yeola Taluka',
    taluka: 'Yeola',
    district: 'Nashik',
    state: 'Maharashtra',
    isActive: true,
    isPlaceholder: false,
    boundaryGeojson: {
      type: 'Polygon',
      coordinates: [
        [
          [74.35, 19.95],
          [74.65, 19.95],
          [74.65, 20.15],
          [74.35, 20.15],
          [74.35, 19.95],
        ],
      ],
    },
  };

  const validVillage = {
    id: '11111111-1111-4111-8111-111111111111',
    serviceAreaId: yeolaArea.id,
    canonicalName: 'PLACEHOLDER_LOCALITY_01',
    isActive: true,
    isPlaceholder: true,
    serviceArea: yeolaArea,
  };

  const inactiveVillage = {
    id: '22222222-2222-4222-8222-222222222222',
    serviceAreaId: yeolaArea.id,
    canonicalName: 'RETIRED_LOCALITY',
    isActive: false,
    isPlaceholder: true,
    serviceArea: yeolaArea,
  };

  const otherTalukaVillage = {
    id: '33333333-3333-4333-8333-333333333333',
    serviceAreaId: 'area-sinnar',
    canonicalName: 'SINNAR',
    isActive: true,
    isPlaceholder: false,
    serviceArea: { ...yeolaArea, id: 'area-sinnar', code: 'SINNAR_TALUKA', taluka: 'Sinnar' },
  };

  let service: ServiceAreaService;

  beforeEach(() => {
    const prismaMock = {
      village: {
        findUnique: jest.fn(async ({ where }) => {
          if (where.id === validVillage.id) return validVillage;
          if (where.id === inactiveVillage.id) return inactiveVillage;
          if (where.id === otherTalukaVillage.id) return otherTalukaVillage;
          return null;
        }),
      },
    };
    service = new ServiceAreaService(prismaMock as never);
  });

  it('accepts a valid active village inside Yeola Taluka', async () => {
    const res = await service.validateYeolaLocation({
      villageId: validVillage.id,
      taluka: 'Yeola',
      district: 'Nashik',
      state: 'Maharashtra',
      lat: 20.04,
      lng: 74.48,
    });
    expect(res.valid).toBe(true);
    expect(res.villageId).toBe(validVillage.id);
  });

  it('rejects out-of-area taluka, district, or state names', async () => {
    await expect(
      service.validateYeolaLocation({
        villageId: validVillage.id,
        taluka: 'Niphad',
        district: 'Nashik',
        state: 'Maharashtra',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });

    await expect(
      service.validateYeolaLocation({
        villageId: validVillage.id,
        district: 'Pune',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });
  });

  it('rejects unknown, inactive, or non-Yeola village IDs', async () => {
    await expect(
      service.validateYeolaLocation({ villageId: '99999999-9999-4999-8999-999999999999' }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });

    await expect(
      service.validateYeolaLocation({ villageId: inactiveVillage.id }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });

    await expect(
      service.validateYeolaLocation({ villageId: otherTalukaVillage.id }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });
  });

  it('rejects GPS coordinates outside configured Yeola boundary polygon', async () => {
    await expect(
      service.validateYeolaLocation({
        villageId: validVillage.id,
        lat: 19.076,
        lng: 72.8777, // Mumbai coordinates outside Yeola polygon
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });
  });
});
