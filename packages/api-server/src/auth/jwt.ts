import jwt from 'jsonwebtoken';
import type { AccessTokenClaims, AuthContext } from './types.js';

export function signAccessToken(
  claims: AuthContext,
  secret: string,
  ttlSeconds: number
): string {
  const payload: AccessTokenClaims = { ...claims, type: 'access' };
  return jwt.sign(payload, secret, { expiresIn: ttlSeconds });
}

export function verifyAccessToken(token: string, secret: string): AuthContext {
  const decoded = jwt.verify(token, secret) as AccessTokenClaims;
  if (decoded.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return {
    userId: decoded.userId,
    email: decoded.email,
    role: decoded.role,
  };
}
