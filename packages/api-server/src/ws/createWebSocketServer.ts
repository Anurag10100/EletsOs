import type { IncomingMessage } from 'node:http';
import type { Redis } from 'ioredis';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifyAccessToken } from '../auth/jwt.js';
import type { ApiServerEnv } from '../config/env.js';
import { parseUserIdFromChannel } from '../notifications/types.js';
import { WORKSPACE_EVENTS_CHANNEL } from '../apm/channels.js';
import { RISK_EVENTS_CHANNEL } from '../apm/riskChannels.js';
import { REVENUE_EVENTS_CHANNEL } from '../revenue/channels.js';
import { PORTFOLIO_EVENTS_CHANNEL } from '../portfolio/channels.js';
import { BRIEFING_EVENTS_CHANNEL } from '../portfolio/briefingChannels.js';
import type { ConnectionManager } from './connectionManager.js';

export interface WebSocketRuntime {
  wss: WebSocketServer;
  stopFanout: () => Promise<void>;
}

function parseToken(req: IncomingMessage): string | null {
  const url = new URL(req.url ?? '/', 'http://localhost');
  return url.searchParams.get('token');
}

export function attachWebSocketServer(
  server: Server,
  env: ApiServerEnv,
  connectionManager: ConnectionManager,
  redisSubscriber: Redis
): WebSocketRuntime {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith('/ws')) {
      socket.destroy();
      return;
    }

    const token = parseToken(req);
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    let auth;
    try {
      auth = verifyAccessToken(token, env.JWT_ACCESS_SECRET);
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, auth.userId);
    });
  });

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage, userId: string) => {
    connectionManager.add(userId, ws);
    ws.send(JSON.stringify({ event: 'connected', userId }));

    ws.on('close', () => {
      connectionManager.remove(userId, ws);
    });
  });

  const onPmessage = (_pattern: string, channel: string, message: string) => {
    const userId = parseUserIdFromChannel(channel);
    if (userId) {
      connectionManager.sendToUser(userId, message);
    }
  };

  const onBroadcastChannelMessage = (channel: string, message: string) => {
    try {
      const eventName =
        channel === REVENUE_EVENTS_CHANNEL
          ? 'revenue'
          : channel === WORKSPACE_EVENTS_CHANNEL
            ? 'workspace'
            : channel === RISK_EVENTS_CHANNEL
              ? 'workspace'
              : channel === PORTFOLIO_EVENTS_CHANNEL
                ? 'portfolio'
                : channel === BRIEFING_EVENTS_CHANNEL
                  ? 'briefing'
                  : null;
      if (!eventName) {
        return;
      }
      connectionManager.broadcast(
        JSON.stringify({ event: eventName, payload: JSON.parse(message) })
      );
    } catch {
      // Ignore malformed pub/sub frames.
    }
  };

  void redisSubscriber.psubscribe('notifications:user:*');
  void redisSubscriber.subscribe(
    REVENUE_EVENTS_CHANNEL,
    WORKSPACE_EVENTS_CHANNEL,
    RISK_EVENTS_CHANNEL,
    PORTFOLIO_EVENTS_CHANNEL,
    BRIEFING_EVENTS_CHANNEL
  );
  redisSubscriber.on('pmessage', onPmessage);
  redisSubscriber.on('message', onBroadcastChannelMessage);

  const stopFanout = async () => {
    redisSubscriber.off('pmessage', onPmessage);
    redisSubscriber.off('message', onBroadcastChannelMessage);
    await redisSubscriber.punsubscribe('notifications:user:*');
    await redisSubscriber.unsubscribe(
      REVENUE_EVENTS_CHANNEL,
      WORKSPACE_EVENTS_CHANNEL,
      RISK_EVENTS_CHANNEL,
      PORTFOLIO_EVENTS_CHANNEL,
      BRIEFING_EVENTS_CHANNEL
    );
  };

  return { wss, stopFanout };
}
