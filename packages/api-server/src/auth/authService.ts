import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { AppError } from '../errors/AppError.js';
import type { AppDependencies } from '../types/deps.js';
import { REFRESH_COOKIE_NAME } from './cookies.js';
import { signAccessToken } from './jwt.js';
import { verifyPassword } from './password.js';
import {
  deleteRefreshSession,
  getRefreshSession,
  storeRefreshSession,
} from './refreshTokenStore.js';
import { createSession, isSessionRevoked, revokeSession } from './sessionRepository.js';
import type { AuthContext, AuthUser } from './types.js';
import { findUserByEmail, findUserById } from './userRepository.js';

export interface LoginResult {
  user: AuthUser;
  accessToken: string;
  refreshTokenId: string;
}

function toAuthUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: AuthUser['role'];
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

function requestMeta(req: Request): { userAgent?: string; ipAddress?: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : req.ip;
  return {
    userAgent: req.get('user-agent') ?? undefined,
    ipAddress: ip,
  };
}

export async function login(
  deps: AppDependencies,
  email: string,
  password: string,
  req: Request
): Promise<LoginResult> {
  const user = await findUserByEmail(deps.postgres, email);
  if (!user || user.status !== 'active') {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const refreshTokenId = randomUUID();
  const expiresAt = new Date(Date.now() + deps.env.JWT_REFRESH_TTL_SECONDS * 1000);
  const meta = requestMeta(req);

  await storeRefreshSession(
    deps.redis.cache,
    refreshTokenId,
    { userId: user.id, email: user.email, role: user.role },
    deps.env.JWT_REFRESH_TTL_SECONDS
  );
  await createSession(deps.postgres, {
    userId: user.id,
    refreshTokenId,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
    expiresAt,
  });

  const authContext: AuthContext = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  return {
    user: toAuthUser(user),
    accessToken: signAccessToken(
      authContext,
      deps.env.JWT_ACCESS_SECRET,
      deps.env.JWT_ACCESS_TTL_SECONDS
    ),
    refreshTokenId,
  };
}

export async function refreshAccessToken(
  deps: AppDependencies,
  refreshTokenId: string
): Promise<{ accessToken: string; user: AuthUser }> {
  if (!refreshTokenId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token missing');
  }

  if (await isSessionRevoked(deps.postgres, refreshTokenId)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Session revoked');
  }

  const session = await getRefreshSession(deps.redis.cache, refreshTokenId);
  if (!session) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token expired or invalid');
  }

  const user = await findUserById(deps.postgres, session.userId);
  if (!user || user.status !== 'active') {
    throw new AppError(401, 'UNAUTHORIZED', 'Account unavailable');
  }

  const authContext: AuthContext = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  return {
    accessToken: signAccessToken(
      authContext,
      deps.env.JWT_ACCESS_SECRET,
      deps.env.JWT_ACCESS_TTL_SECONDS
    ),
    user: toAuthUser(user),
  };
}

export async function logout(deps: AppDependencies, refreshTokenId: string): Promise<void> {
  if (!refreshTokenId) {
    return;
  }
  await revokeSession(deps.postgres, refreshTokenId);
  await deleteRefreshSession(deps.redis.cache, refreshTokenId);
}

export function readRefreshTokenId(req: Request): string | undefined {
  return req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
}

export async function getCurrentUser(
  deps: AppDependencies,
  auth: AuthContext
): Promise<AuthUser> {
  const user = await findUserById(deps.postgres, auth.userId);
  if (!user || user.status !== 'active') {
    throw new AppError(401, 'UNAUTHORIZED', 'Account unavailable');
  }
  return toAuthUser(user);
}
