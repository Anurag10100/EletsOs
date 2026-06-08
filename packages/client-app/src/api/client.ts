import { loadEnv } from '../config/env';
import type { LoginResponse, MeResponse } from '../auth/types';
import { clearStoredAccessToken, getStoredAccessToken, setStoredAccessToken } from '../auth/tokenStorage';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type RequestOptions = RequestInit & { skipAuth?: boolean; retry?: boolean };

export class ApiClient {
  private accessToken: string | null = getStoredAccessToken();

  setAccessToken(token: string | null): void {
    this.accessToken = token;
    if (token) {
      setStoredAccessToken(token);
    } else {
      clearStoredAccessToken();
    }
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const body = await this.request<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    });
    this.setAccessToken(body.accessToken);
    return body;
  }

  async refresh(): Promise<LoginResponse> {
    const body = await this.request<LoginResponse>('/api/v1/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      retry: true,
    });
    this.setAccessToken(body.accessToken);
    return body;
  }

  async logout(): Promise<void> {
    await this.request<void>('/api/v1/auth/logout', { method: 'POST', skipAuth: true, retry: true });
    this.setAccessToken(null);
  }

  async me(): Promise<MeResponse> {
    return this.request<MeResponse>('/api/v1/auth/me');
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const env = loadEnv();
    const headers = new Headers(options.headers);
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (!isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (!options.skipAuth && this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }

    const response = await fetch(`${env.apiBaseUrl}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (response.status === 401 && !options.retry && !options.skipAuth) {
      try {
        await this.refresh();
        return this.request<T>(path, { ...options, retry: true });
      } catch {
        this.setAccessToken(null);
        throw new ApiError(401, 'UNAUTHORIZED', 'Session expired');
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        response.status,
        payload.error?.code ?? 'REQUEST_FAILED',
        payload.error?.message ?? 'Request failed',
        payload
      );
    }

    return payload as T;
  }
}

export const apiClient = new ApiClient();
