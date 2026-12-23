import { NotificationsService } from '../notifications/notifications.service';

describe('NotificationsService (idempotency, preferences, retries, dead-letter)', () => {
  let notifications: Array<Record<string, unknown>>;
  let prefs: Array<Record<string, unknown>>;
  let tokens: Array<Record<string, unknown>>;
  let pushCalls: number;
  let shouldFailPush: boolean;
  let service: NotificationsService;

  beforeEach(() => {
    notifications = [];
    prefs = [];
    tokens = [{ userId: 'u-1', fcmToken: 'fcm-token-1', isActive: true }];
    pushCalls = 0;
    shouldFailPush = false;

    const prismaMock = {
      notification: {
        findUnique: jest.fn(async ({ where }) => {
          return (
            notifications.find((n) =>
              where.eventId ? n.eventId === where.eventId : n.id === where.id,
            ) ?? null
          );
        }),
        create: jest.fn(async ({ data }) => {
          const rec = {
            id: `notif-${notifications.length + 1}`,
            attempts: 0,
            readAt: null,
            createdAt: new Date(),
            ...data,
          };
          notifications.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const rec = notifications.find((n) => n.id === where.id)!;
          Object.assign(rec, data);
          return rec;
        }),
      },
      notificationPreference: {
        findUnique: jest.fn(
          async ({ where }) => prefs.find((p) => p.userId === where.userId) ?? null,
        ),
      },
      deviceToken: {
        findMany: jest.fn(async ({ where }) =>
          tokens.filter((t) => t.userId === where.userId && t.isActive),
        ),
      },
    };

    const pushProviderMock = {
      sendPush: jest.fn(async () => {
        pushCalls++;
        if (shouldFailPush) {
          throw new Error('FCM temporary outage');
        }
        return { sentCount: 1 };
      }),
    };

    service = new NotificationsService(prismaMock as never, pushProviderMock as never);
  });

  it('deduplicates notifications with the same eventId', async () => {
    const r1 = await service.notifyEvent({
      recipientUserId: 'u-1',
      eventId: 'APPLICATION_RECEIVED:app-1',
      type: 'APPLICATION_RECEIVED',
      payload: { jobTitle: 'Saree Packing' },
    });
    expect(r1.deduplicated).toBe(false);
    expect(pushCalls).toBe(1);

    const r2 = await service.notifyEvent({
      recipientUserId: 'u-1',
      eventId: 'APPLICATION_RECEIVED:app-1',
      type: 'APPLICATION_RECEIVED',
      payload: { jobTitle: 'Saree Packing' },
    });
    expect(r2.deduplicated).toBe(true);
    expect(notifications).toHaveLength(1);
    expect(pushCalls).toBe(1);
  });

  it('respects pushEnabled=false while persisting in-app notification', async () => {
    prefs.push({ userId: 'u-1', pushEnabled: false, smsEnabled: true, jobUpdatesEnabled: true });

    await service.notifyEvent({
      recipientUserId: 'u-1',
      eventId: 'JOB_CLOSED:job-1',
      type: 'JOB_CLOSED',
      payload: { jobId: 'job-1' },
    });

    expect(notifications).toHaveLength(1);
    expect(notifications[0].channel).toBe('IN_APP');
    expect(pushCalls).toBe(0);
  });

  it('marks notification as FAILED then DEAD_LETTER after exhausted push delivery attempts', async () => {
    shouldFailPush = true;
    const res = await service.notifyEvent({
      recipientUserId: 'u-1',
      eventId: 'FAIL_TEST:1',
      type: 'APPLICATION_ACCEPTED',
      payload: { title: 'Test' },
    });

    const id = res.notification!.id as string;
    expect(notifications[0].deliveryStatus).toBe('FAILED');
    expect(notifications[0].attempts).toBe(1);

    await service.deliverNotification(id);
    expect(notifications[0].deliveryStatus).toBe('FAILED');
    expect(notifications[0].attempts).toBe(2);

    await service.deliverNotification(id);
    expect(notifications[0].deliveryStatus).toBe('DEAD_LETTER');
    expect(notifications[0].attempts).toBe(3);
  });
});
