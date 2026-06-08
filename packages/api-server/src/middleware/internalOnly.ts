import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';

/** Parses an IPv4 address into a 32-bit integer, or null if invalid. */
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }
  let value = 0;
  for (const part of parts) {
    const n = Number.parseInt(part, 10);
    if (Number.isNaN(n) || n < 0 || n > 255) {
      return null;
    }
    value = (value << 8) + n;
  }
  return value >>> 0;
}

/** Returns true when `ip` falls within `cidr` (IPv4 only). */
export function ipMatchesCidr(ip: string, cidr: string): boolean {
  const [network, prefixRaw] = cidr.split('/');
  if (!network || prefixRaw === undefined) {
    return false;
  }
  const prefix = Number.parseInt(prefixRaw, 10);
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) {
    return false;
  }

  const ipInt = ipv4ToInt(ip);
  const networkInt = ipv4ToInt(network);
  if (ipInt === null || networkInt === null) {
    return false;
  }

  if (prefix === 0) {
    return true;
  }

  const mask = prefix === 32 ? 0xffffffff : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (networkInt & mask);
}

export function isIpAllowed(ip: string, allowedCidrs: string[]): boolean {
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return allowedCidrs.some((cidr) => ipMatchesCidr(normalized, cidr));
}

/** Restricts /internal/* to callers from configured private-network CIDRs. */
export function createInternalOnlyMiddleware(allowedCidrs: string[]): RequestHandler {
  return (req, _res, next) => {
    const clientIp = req.ip ?? req.socket.remoteAddress ?? '';
    if (!isIpAllowed(clientIp, allowedCidrs)) {
      next(new AppError(403, 'FORBIDDEN', 'Internal endpoints are not accessible from this network'));
      return;
    }
    next();
  };
}
