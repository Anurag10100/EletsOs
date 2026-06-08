import type { Redis } from 'ioredis';
import type pg from 'pg';
import {
  countUnreadNotifications,
  insertNotification,
  listNotificationsForUser,
  markNotificationRead,
} from './notificationRepository.js';
import type {
  NotificationRecord,
  NotificationWireMessage,
  PublishNotificationInput,
} from './types.js';
import { userNotificationChannel } from './types.js';

export async function publishNotification(
  pool: pg.Pool,
  redisCache: Redis,
  input: PublishNotificationInput
): Promise<NotificationRecord> {
  const notification = await insertNotification(pool, {
    userId: input.userId,
    type: input.type,
    payload: input.payload ?? {},
  });

  const wire: NotificationWireMessage = {
    event: 'notification',
    notification,
  };
  await redisCache.publish(userNotificationChannel(input.userId), JSON.stringify(wire));
  return notification;
}

export async function getNotificationsForUser(
  pool: pg.Pool,
  userId: string
): Promise<{ notifications: NotificationRecord[]; unreadCount: number }> {
  const [notifications, unreadCount] = await Promise.all([
    listNotificationsForUser(pool, userId),
    countUnreadNotifications(pool, userId),
  ]);
  return { notifications, unreadCount };
}

export async function markNotificationAsRead(
  pool: pg.Pool,
  userId: string,
  notificationId: string
): Promise<NotificationRecord | null> {
  return markNotificationRead(pool, notificationId, userId);
}
