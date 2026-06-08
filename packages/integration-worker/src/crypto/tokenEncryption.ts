import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function deriveKey(secret: string): Buffer {
  return scryptSync(secret, 'eletsos-oauth-salt', KEY_LENGTH);
}

/** Encrypts plaintext with AES-256-GCM; returns base64(iv:ciphertext:authTag). */
export function encryptToken(plaintext: string, secret: string): string {
  const key = deriveKey(secret);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString('base64'), encrypted.toString('base64'), authTag.toString('base64')].join(
    ':'
  );
}

/** Decrypts a value produced by encryptToken. */
export function decryptToken(payload: string, secret: string): string {
  const [ivB64, dataB64, tagB64] = payload.split(':');
  if (!ivB64 || !dataB64 || !tagB64) {
    throw new Error('Invalid encrypted token format');
  }
  const key = deriveKey(secret);
  const iv = Buffer.from(ivB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
