/** Typed access to Vite-injected environment variables. */
export interface ClientAppEnv {
  apiBaseUrl: string;
  wsUrl: string;
}

export function loadEnv(): ClientAppEnv {
  return {
    apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000',
    wsUrl: import.meta.env.VITE_WS_URL ?? 'ws://localhost:4000/ws',
  };
}
