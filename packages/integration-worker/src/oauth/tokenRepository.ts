import type pg from 'pg';
import { decryptToken, encryptToken } from '../crypto/tokenEncryption.js';

export interface OAuthTokenRecord {
  integration: string;
  accountRef: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
}

export interface StoredOAuthToken {
  integration: string;
  accountRef: string;
  expiresAt: Date | null;
}

/** Persists OAuth tokens encrypted at rest in PostgreSQL. */
export class OAuthTokenRepository {
  constructor(
    private readonly pool: pg.Pool,
    private readonly encryptionKey: string
  ) {}

  async upsert(record: OAuthTokenRecord): Promise<void> {
    const accessEncrypted = encryptToken(record.accessToken, this.encryptionKey);
    const refreshEncrypted = record.refreshToken
      ? encryptToken(record.refreshToken, this.encryptionKey)
      : null;

    await this.pool.query(
      `INSERT INTO oauth_tokens (integration, account_ref, access_token_encrypted, refresh_token_encrypted, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (integration, account_ref) DO UPDATE SET
         access_token_encrypted = EXCLUDED.access_token_encrypted,
         refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
         expires_at = EXCLUDED.expires_at,
         updated_at = now()`,
      [
        record.integration,
        record.accountRef,
        accessEncrypted,
        refreshEncrypted,
        record.expiresAt ?? null,
      ]
    );
  }

  async get(integration: string, accountRef: string): Promise<OAuthTokenRecord | null> {
    const result = await this.pool.query<{
      integration: string;
      account_ref: string;
      access_token_encrypted: string;
      refresh_token_encrypted: string | null;
      expires_at: Date | null;
    }>(
      `SELECT integration, account_ref, access_token_encrypted, refresh_token_encrypted, expires_at
       FROM oauth_tokens WHERE integration = $1 AND account_ref = $2`,
      [integration, accountRef]
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      integration: row.integration,
      accountRef: row.account_ref,
      accessToken: decryptToken(row.access_token_encrypted, this.encryptionKey),
      refreshToken: row.refresh_token_encrypted
        ? decryptToken(row.refresh_token_encrypted, this.encryptionKey)
        : undefined,
      expiresAt: row.expires_at ?? undefined,
    };
  }

  async delete(integration: string, accountRef: string): Promise<void> {
    await this.pool.query(
      `DELETE FROM oauth_tokens WHERE integration = $1 AND account_ref = $2`,
      [integration, accountRef]
    );
  }

  async listAccountRefs(integration: string): Promise<string[]> {
    const result = await this.pool.query<{ account_ref: string }>(
      `SELECT account_ref FROM oauth_tokens WHERE integration = $1 ORDER BY updated_at DESC`,
      [integration]
    );
    return result.rows.map((row) => row.account_ref);
  }
}
