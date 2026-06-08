import { useEffect } from 'react';
import { apiClient } from '../api/client';
import { loadEnv } from '../config/env';
import { getStoredAccessToken } from '../auth/tokenStorage';

/** Refreshes briefing and recommendation views when lifecycle events arrive. */
export function useBriefingLiveRefresh(onRefresh: () => void): void {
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
          message.event === 'briefing' &&
          (message.payload?.type === 'BriefingReady' ||
            message.payload?.type === 'RecommendationCreated')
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
