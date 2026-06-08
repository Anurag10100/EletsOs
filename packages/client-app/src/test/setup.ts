import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

vi.stubGlobal('ResizeObserver', MockResizeObserver);

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  close = vi.fn();
  send = vi.fn();

  constructor(_url: string) {
    queueMicrotask(() => {
      this.onopen?.({} as Event);
    });
  }
}

vi.stubGlobal('WebSocket', MockWebSocket);

vi.stubGlobal(
  'fetch',
  vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/v1/notifications')) {
      return Response.json({ notifications: [], unreadCount: 0 });
    }
    if (url.includes('/api/v1/graph/people')) {
      return Response.json({ items: [], total: 0, page: 1, pageSize: 20 });
    }
    if (url.includes('/api/v1/graph/organizations')) {
      return Response.json({ items: [], total: 0, page: 1, pageSize: 20 });
    }
    if (url.includes('/api/v1/graph/topics')) {
      return Response.json({ topics: [] });
    }
    if (url.includes('/api/v1/graph/events')) {
      return Response.json({ events: [] });
    }
    if (url.includes('/api/v1/graph/nodes/')) {
      return Response.json({
        node: {
          entityType: 'person',
          id: 'person-1',
          name: 'Anita Sharma',
          updatedAt: '2026-06-08T00:00:00Z',
          isStale: false,
          properties: { email: 'anita@example.com', title: 'Director' },
          topics: [],
          worksAt: [],
          associatedPeople: [],
          relationships: [],
          engagementHistory: [],
        },
      });
    }
    if (url.includes('/api/v1/graph/search')) {
      return Response.json({ results: [] });
    }
    return Response.json(
      { error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } },
      { status: 401 }
    );
  })
);
