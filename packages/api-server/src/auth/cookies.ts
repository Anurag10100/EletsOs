export const REFRESH_COOKIE_NAME = 'eletsos_refresh';

export function refreshCookieOptions(maxAgeSeconds: number, secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/api/v1/auth',
    maxAge: maxAgeSeconds * 1000,
  };
}

export function clearRefreshCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/api/v1/auth',
    maxAge: 0,
  };
}
