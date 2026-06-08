import { describe, expect, it, vi } from 'vitest';
import { ConnectionManager } from './connectionManager.js';

describe('ConnectionManager', () => {
  it('tracks and sends to user sockets', () => {
    const manager = new ConnectionManager();
    const socket = { readyState: 1, OPEN: 1, send: vi.fn() } as never;

    manager.add('user-1', socket);
    manager.sendToUser('user-1', '{"event":"notification"}');

    expect(socket.send).toHaveBeenCalledWith('{"event":"notification"}');
    manager.remove('user-1', socket);
    expect(manager.connectionCount()).toBe(0);
  });
});
