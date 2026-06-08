import { createHmac, timingSafeEqual } from 'node:crypto';

/** Verifies an HMAC-SHA256 signature over a raw request body (hex or base64). */
export function verifyHmacSignature(
  rawBody: string,
  signature: string,
  secret: string,
  encoding: 'hex' | 'base64' = 'hex'
): boolean {
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest(encoding);
  try {
    const sigBuf = Buffer.from(signature, encoding);
    const expBuf = Buffer.from(expected, encoding);
    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}
