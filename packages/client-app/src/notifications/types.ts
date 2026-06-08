export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'delivered' | 'read';
  createdAt: string;
  readAt: string | null;
}

export interface NotificationWireMessage {
  event: 'notification';
  notification: NotificationItem;
}

export interface NotificationsSnapshot {
  notifications: NotificationItem[];
  unreadCount: number;
}
