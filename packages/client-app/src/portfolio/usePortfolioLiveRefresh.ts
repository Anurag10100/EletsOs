import { useEffect } from 'react';
import { apiClient } from '../api/client';
import { loadEnv } from '../config/env';
import { getStoredAccessToken } from '../auth/tokenStorage';

/** Refreshes portfolio views when PortfolioUpdated events arrive over WebSocket. */
export function usePortfolioLiveRefresh(onRefresh: () => void): void {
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
        if (message.event === 'portfolio' && message.payload?.type === 'PortfolioUpdated') {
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
