import type { WebSocket } from 'ws';

/** Tracks active WebSocket connections per authenticated user. */
export class ConnectionManager {
  private readonly connections = new Map<string, Set<WebSocket>>();

  add(userId: string, socket: WebSocket): void {
    const existing = this.connections.get(userId) ?? new Set<WebSocket>();
    existing.add(socket);
    this.connections.set(userId, existing);
  }

  remove(userId: string, socket: WebSocket): void {
    const existing = this.connections.get(userId);
    if (!existing) {
      return;
    }
    existing.delete(socket);
    if (existing.size === 0) {
      this.connections.delete(userId);
    }
  }

  sendToUser(userId: string, payload: string): void {
    const sockets = this.connections.get(userId);
    if (!sockets) {
      return;
    }
    for (const socket of sockets) {
      if (socket.readyState === socket.OPEN) {
        socket.send(payload);
      }
    }
  }

  broadcast(payload: string): void {
    for (const sockets of this.connections.values()) {
      for (const socket of sockets) {
        if (socket.readyState === socket.OPEN) {
          socket.send(payload);
        }
      }
    }
  }

  closeAll(): void {
    for (const sockets of this.connections.values()) {
      for (const socket of sockets) {
        socket.close();
      }
    }
    this.connections.clear();
  }

  connectionCount(): number {
    let total = 0;
    for (const sockets of this.connections.values()) {
      total += sockets.size;
    }
    return total;
  }
}
