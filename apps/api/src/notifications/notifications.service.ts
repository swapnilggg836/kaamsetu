import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ErrorCode } from '@kaamsetu/shared';
import { Prisma } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { PUSH_PROVIDER, PushProvider } from '../providers/interfaces';

export interface NotifyEventInput {
  recipientUserId: string;
  eventId: string;
  type: string;
  payload: Record<string, unknown>;
  sendPush?: boolean;
}

const QUEUE_NAME = 'kaamsetu-notifications';
const MAX_PUSH_ATTEMPTS = 3;

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private redisConn: IORedis | null = null;
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_PROVIDER) private readonly pushProvider: PushProvider,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl || process.env.NODE_ENV === 'test') {
      return;
    }

    try {
      this.redisConn = new IORedis(redisUrl, {
        maxRetriesPerRequest: null,
        lazyConnect: true,
        enableReadyCheck: false,
      });
      this.redisConn.on('error', (err) => {
        this.logger.warn(`Redis connection warning (falling back if offline): ${err.message}`);
      });
      await this.redisConn.connect();

      this.queue = new Queue(QUEUE_NAME, { connection: this.redisConn });
      this.worker = new Worker(
        QUEUE_NAME,
        async (job) => {
          await this.deliverNotification((job.data as { notificationId: string }).notificationId);
        },
        { connection: this.redisConn },
      );

      this.worker.on('failed', (job, err) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? MAX_PUSH_ATTEMPTS)) {
          const notificationId = (job.data as { notificationId?: string }).notificationId;
          if (notificationId) {
            void this.markDeadLetter(notificationId).catch(() => undefined);
          }
        }
        this.logger.warn(`Notification job ${job?.id} failed: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(
        `BullMQ disabled (Redis unavailable): ${err instanceof Error ? err.message : String(err)}`,
      );
      await this.cleanupQueue();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.cleanupQueue();
  }

  private async cleanupQueue(): Promise<void> {
    if (this.worker) {
      await this.worker.close().catch(() => undefined);
      this.worker = null;
    }
    if (this.queue) {
      await this.queue.close().catch(() => undefined);
      this.queue = null;
    }
    if (this.redisConn) {
      this.redisConn.disconnect();
      this.redisConn = null;
    }
  }

  /**
   * Persists an idempotent notification record (unique eventId) and enqueues/delivers push if enabled.
   */
  async notifyEvent(input: NotifyEventInput) {
    const existing = await this.prisma.notification.findUnique({
      where: { eventId: input.eventId },
    });
    if (existing) {
      return { deduplicated: true, notification: existing };
    }

    const prefs = await this.prisma.notificationPreference.findUnique({
      where: { userId: input.recipientUserId },
    });

    const pushAllowed = (input.sendPush ?? true) && (prefs?.pushEnabled ?? true);

    let notification;
    try {
      notification = await this.prisma.notification.create({
        data: {
          recipientUserId: input.recipientUserId,
          eventId: input.eventId,
          type: input.type,
          channel: pushAllowed ? 'PUSH' : 'IN_APP',
          payload: input.payload as Prisma.InputJsonValue,
          deliveryStatus: pushAllowed ? 'PENDING' : 'SENT',
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const dup = await this.prisma.notification.findUnique({
          where: { eventId: input.eventId },
        });
        return { deduplicated: true, notification: dup };
      }
      throw err;
    }

    if (pushAllowed) {
      if (this.queue) {
        await this.queue.add(
          'deliver-push',
          { notificationId: notification.id },
          {
            jobId: input.eventId,
            attempts: MAX_PUSH_ATTEMPTS,
            backoff: { type: 'exponential', delay: 3000 },
            removeOnComplete: true,
          },
        );
      } else {
        await this.deliverNotification(notification.id);
      }
    }

    return { deduplicated: false, notification };
  }

  async deliverNotification(notificationId: string) {
    const notif = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notif || notif.deliveryStatus === 'SENT' || notif.deliveryStatus === 'DEAD_LETTER') {
      return notif;
    }

    const tokens = await this.prisma.deviceToken.findMany({
      where: { userId: notif.recipientUserId, isActive: true },
      select: { fcmToken: true },
    });

    const nextAttempts = notif.attempts + 1;
    if (tokens.length === 0) {
      return this.prisma.notification.update({
        where: { id: notificationId },
        data: { attempts: nextAttempts, deliveryStatus: 'SENT' },
      });
    }

    try {
      const payloadObj = (notif.payload ?? {}) as { title?: string; body?: string };
      await this.pushProvider.sendPush({
        tokens: tokens.map((t) => t.fcmToken),
        title: payloadObj.title ?? 'KaamSetu',
        body: payloadObj.body ?? notif.type,
        data: { type: notif.type, notificationId: notif.id },
      });

      return this.prisma.notification.update({
        where: { id: notificationId },
        data: { attempts: nextAttempts, deliveryStatus: 'SENT' },
      });
    } catch (err) {
      const nextStatus = nextAttempts >= MAX_PUSH_ATTEMPTS ? 'DEAD_LETTER' : 'FAILED';
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: { attempts: nextAttempts, deliveryStatus: nextStatus },
      });
      if (this.queue) {
        throw err; // Let BullMQ retry until attempts exhausted
      }
      return { id: notificationId, deliveryStatus: nextStatus, attempts: nextAttempts };
    }
  }

  async markDeadLetter(notificationId: string) {
    await this.prisma.notification.update({
      where: { id: notificationId },
      data: { deliveryStatus: 'DEAD_LETTER' },
    });
  }

  async listMyNotifications(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { recipientUserId: userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where: { recipientUserId: userId } }),
      this.prisma.notification.count({ where: { recipientUserId: userId, readAt: null } }),
    ]);
    return { items, page, limit, total, unreadCount };
  }

  async markRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientUserId: userId },
    });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
  }

  async markAllRead(userId: string) {
    const res = await this.prisma.notification.updateMany({
      where: { recipientUserId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }

  async getPreferences(userId: string) {
    const prefs = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    return (
      prefs ?? {
        userId,
        pushEnabled: true,
        smsEnabled: true,
        jobUpdatesEnabled: true,
      }
    );
  }

  async updatePreferences(
    userId: string,
    dto: { pushEnabled?: boolean; smsEnabled?: boolean; jobUpdatesEnabled?: boolean },
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: {
        ...(dto.pushEnabled !== undefined ? { pushEnabled: dto.pushEnabled } : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: dto.smsEnabled } : {}),
        ...(dto.jobUpdatesEnabled !== undefined
          ? { jobUpdatesEnabled: dto.jobUpdatesEnabled }
          : {}),
      },
      create: {
        userId,
        pushEnabled: dto.pushEnabled ?? true,
        smsEnabled: dto.smsEnabled ?? true,
        jobUpdatesEnabled: dto.jobUpdatesEnabled ?? true,
      },
    });
  }

  async registerDeviceToken(userId: string, dto: { platform: string; fcmToken: string }) {
    return this.prisma.deviceToken.upsert({
      where: { fcmToken: dto.fcmToken },
      update: { userId, platform: dto.platform, isActive: true, lastSeenAt: new Date() },
      create: { userId, platform: dto.platform, fcmToken: dto.fcmToken, isActive: true },
    });
  }

  async deactivateDeviceToken(userId: string, token: string) {
    await this.prisma.deviceToken.updateMany({
      where: { userId, fcmToken: token },
      data: { isActive: false },
    });
    return { removed: true };
  }
}
