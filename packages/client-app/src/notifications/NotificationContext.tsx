import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiClient } from '../api/client';
import { loadEnv } from '../config/env';
import { getStoredAccessToken } from '../auth/tokenStorage';
import { useAuth } from '../auth/AuthContext';
import type { NotificationItem, NotificationWireMessage, NotificationsSnapshot } from './types';

export interface NotificationState extends NotificationsSnapshot {
  isConnected: boolean;
  markRead: (notificationId: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationState | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const snapshot = await apiClient.request<NotificationsSnapshot>('/api/v1/notifications');
    setNotifications(snapshot.notifications);
    setUnreadCount(snapshot.unreadCount);
  }, []);

  const markRead = useCallback(async (notificationId: string) => {
    await apiClient.request(`/api/v1/notifications/${notificationId}/read`, { method: 'POST' });
    setNotifications((current) =>
      current.map((item) =>
        item.id === notificationId
          ? { ...item, status: 'read', readAt: new Date().toISOString() }
          : item
      )
    );
    setUnreadCount((count) => Math.max(0, count - 1));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setIsConnected(false);
      socketRef.current?.close();
      socketRef.current = null;
      return;
    }

    void refresh();

    let attempts = 0;
    const connect = () => {
      const token = getStoredAccessToken() ?? apiClient.getAccessToken();
      if (!token) {
        return;
      }

      const wsUrl = `${loadEnv().wsUrl}?token=${encodeURIComponent(token)}`;
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        attempts = 0;
        setIsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as NotificationWireMessage;
          if (message.event === 'notification') {
            setNotifications((current) => [message.notification, ...current]);
            setUnreadCount((count) => count + 1);
          }
        } catch {
          // Ignore malformed frames in WO-8 scaffold.
        }
      };

      socket.onclose = () => {
        setIsConnected(false);
        const delay = Math.min(30_000, 1000 * 2 ** attempts);
        attempts += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [isAuthenticated, refresh]);

  const value = useMemo<NotificationState>(
    () => ({
      notifications,
      unreadCount,
      isConnected,
      markRead,
      refresh,
    }),
    [notifications, unreadCount, isConnected, markRead, refresh]
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationState {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
}
