import { useEffect } from 'react';
import { apiClient } from '../api/client';
import { loadEnv } from '../config/env';
import { getStoredAccessToken } from '../auth/tokenStorage';

/** Refreshes workspace data when APM pub/sub events arrive over WebSocket. */
export function useWorkspaceLiveRefresh(eventId: string | undefined, onRefresh: () => void): void {
  useEffect(() => {
    if (!eventId) {
      return;
    }

    const token = getStoredAccessToken() ?? apiClient.getAccessToken();
    if (!token) {
      return;
    }

    const wsUrl = `${loadEnv().wsUrl}?token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(wsUrl);

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as {
          event?: string;
          payload?: { type?: string; eventId?: string };
        };
        if (
          message.event === 'workspace' &&
          message.payload?.eventId === eventId &&
          (message.payload.type === 'TaskUpdated' ||
            message.payload.type === 'TaskAssigned' ||
            message.payload.type === 'TasksGenerated' ||
            message.payload.type === 'StatusReportReady')
        ) {
          onRefresh();
        }
      } catch {
        // Ignore malformed frames.
      }
    };

    return () => {
      socket.close();
    };
  }, [eventId, onRefresh]);
}
