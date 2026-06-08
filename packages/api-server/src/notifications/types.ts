export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'delivered' | 'read';
  createdAt: string;
  readAt: string | null;
}

export interface PublishNotificationInput {
  userId: string;
  type: string;
  payload?: Record<string, unknown>;
}

export interface NotificationWireMessage {
  event: 'notification';
  notification: NotificationRecord;
}

export function userNotificationChannel(userId: string): string {
  return `notifications:user:${userId}`;
}

export function parseUserIdFromChannel(channel: string): string | null {
  const prefix = 'notifications:user:';
  return channel.startsWith(prefix) ? channel.slice(prefix.length) : null;
}
