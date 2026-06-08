import { useEffect } from 'react';
import { apiClient } from '../api/client';
import { loadEnv } from '../config/env';
import { getStoredAccessToken } from '../auth/tokenStorage';

/** Refreshes forecast data when revenue pub/sub events arrive over WebSocket. */
export function useForecastLiveRefresh(onRefresh: () => void): void {
  useEffect(() => {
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
          payload?: { type?: string };
        };
        if (
          message.event === 'revenue' &&
          (message.payload?.type === 'ForecastUpdated' ||
            message.payload?.type === 'RevenueRiskAlert')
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
  }, [onRefresh]);
}
