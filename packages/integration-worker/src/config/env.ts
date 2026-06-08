/**
 * Centralized, fail-fast environment loading for the Integration Worker.
 * OAuth client credentials are added per-integration in WO-6 and later.
 */

export interface IntegrationWorkerEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  DATABASE_URL: string;
  REDIS_URL: string;
  WEBHOOK_PORT: number;
  OAUTH_ENCRYPTION_KEY: string;
  HUBSPOT_CLIENT_ID: string | null;
  HUBSPOT_CLIENT_SECRET: string | null;
  HUBSPOT_REDIRECT_URI: string | null;
  HUBSPOT_WEBHOOK_SECRET: string | null;
  HUBSPOT_SYNC_INTERVAL_MS: number;
  GMAIL_CLIENT_ID: string | null;
  GMAIL_CLIENT_SECRET: string | null;
  GMAIL_REDIRECT_URI: string | null;
  GMAIL_SYNC_INTERVAL_MS: number;
  GMAIL_REQUEST_BUDGET_PER_SYNC: number;
  ZOHO_CLIENT_ID: string | null;
  ZOHO_CLIENT_SECRET: string | null;
  ZOHO_REDIRECT_URI: string | null;
  ZOHO_ACCOUNTS_BASE: string;
  ZOHO_FORMS_API_BASE: string;
  ZOHO_SYNC_INTERVAL_MS: number;
  ZOHO_REQUEST_BUDGET_PER_SYNC: number;
  WHATSAPP_GRAPH_API_BASE: string;
  WHATSAPP_APP_SECRET: string | null;
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: string | null;
  WHATSAPP_WEBHOOK_PUBLIC_URL: string;
  WHATSAPP_SYNC_INTERVAL_MS: number;
  LINKEDIN_CLIENT_ID: string | null;
  LINKEDIN_CLIENT_SECRET: string | null;
  LINKEDIN_REDIRECT_URI: string | null;
  LINKEDIN_API_BASE: string;
  LINKEDIN_SYNC_INTERVAL_MS: number;
  LINKEDIN_REQUEST_BUDGET_PER_SYNC: number;
  LINKEDIN_CONTACT_SYNC_LIMIT: number;
  LINKEDIN_ORGANIZATION_SYNC_LIMIT: number;
  LINKEDIN_MIN_REQUEST_INTERVAL_MS: number;
  NEO4J_URI: string | null;
  NEO4J_USER: string;
  NEO4J_PASSWORD: string;
}

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function toInt(name: string, value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer, received: ${value}`);
  }
  return parsed;
}

export function loadEnv(): IntegrationWorkerEnv {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as IntegrationWorkerEnv['NODE_ENV'];

  return {
    NODE_ENV: nodeEnv,
    DATABASE_URL: required(
      'DATABASE_URL',
      'postgresql://eletsos:eletsos@localhost:5432/eletsos'
    ),
    REDIS_URL: required('REDIS_URL', 'redis://localhost:6379/0'),
    WEBHOOK_PORT: toInt('WEBHOOK_PORT', process.env.WEBHOOK_PORT ?? '4100'),
    OAUTH_ENCRYPTION_KEY: required(
      'OAUTH_ENCRYPTION_KEY',
      'dev_oauth_encryption_key_change_me_32b'
    ),
    HUBSPOT_CLIENT_ID: process.env.HUBSPOT_CLIENT_ID ?? null,
    HUBSPOT_CLIENT_SECRET: process.env.HUBSPOT_CLIENT_SECRET ?? null,
    HUBSPOT_REDIRECT_URI:
      process.env.HUBSPOT_REDIRECT_URI ?? 'http://localhost:4100/oauth/callback/hubspot',
    HUBSPOT_WEBHOOK_SECRET: process.env.HUBSPOT_WEBHOOK_SECRET ?? null,
    HUBSPOT_SYNC_INTERVAL_MS: toInt(
      'HUBSPOT_SYNC_INTERVAL_MS',
      process.env.HUBSPOT_SYNC_INTERVAL_MS ?? String(15 * 60 * 1000)
    ),
    GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID ?? null,
    GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET ?? null,
    GMAIL_REDIRECT_URI:
      process.env.GMAIL_REDIRECT_URI ?? 'http://localhost:4100/oauth/callback/gmail',
    GMAIL_SYNC_INTERVAL_MS: toInt(
      'GMAIL_SYNC_INTERVAL_MS',
      process.env.GMAIL_SYNC_INTERVAL_MS ?? String(30 * 60 * 1000)
    ),
    GMAIL_REQUEST_BUDGET_PER_SYNC: toInt(
      'GMAIL_REQUEST_BUDGET_PER_SYNC',
      process.env.GMAIL_REQUEST_BUDGET_PER_SYNC ?? '40'
    ),
    ZOHO_CLIENT_ID: process.env.ZOHO_CLIENT_ID ?? null,
    ZOHO_CLIENT_SECRET: process.env.ZOHO_CLIENT_SECRET ?? null,
    ZOHO_REDIRECT_URI:
      process.env.ZOHO_REDIRECT_URI ?? 'http://localhost:4100/oauth/callback/zoho',
    ZOHO_ACCOUNTS_BASE: process.env.ZOHO_ACCOUNTS_BASE ?? 'https://accounts.zoho.com',
    ZOHO_FORMS_API_BASE: process.env.ZOHO_FORMS_API_BASE ?? 'https://forms.zoho.com/api',
    ZOHO_SYNC_INTERVAL_MS: toInt(
      'ZOHO_SYNC_INTERVAL_MS',
      process.env.ZOHO_SYNC_INTERVAL_MS ?? String(15 * 60 * 1000)
    ),
    ZOHO_REQUEST_BUDGET_PER_SYNC: toInt(
      'ZOHO_REQUEST_BUDGET_PER_SYNC',
      process.env.ZOHO_REQUEST_BUDGET_PER_SYNC ?? '50'
    ),
    WHATSAPP_GRAPH_API_BASE:
      process.env.WHATSAPP_GRAPH_API_BASE ?? 'https://graph.facebook.com/v21.0',
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET ?? null,
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? null,
    WHATSAPP_WEBHOOK_PUBLIC_URL:
      process.env.WHATSAPP_WEBHOOK_PUBLIC_URL ??
      `http://localhost:${process.env.WEBHOOK_PORT ?? '4100'}`,
    WHATSAPP_SYNC_INTERVAL_MS: toInt(
      'WHATSAPP_SYNC_INTERVAL_MS',
      process.env.WHATSAPP_SYNC_INTERVAL_MS ?? String(15 * 60 * 1000)
    ),
    LINKEDIN_CLIENT_ID: process.env.LINKEDIN_CLIENT_ID ?? null,
    LINKEDIN_CLIENT_SECRET: process.env.LINKEDIN_CLIENT_SECRET ?? null,
    LINKEDIN_REDIRECT_URI:
      process.env.LINKEDIN_REDIRECT_URI ?? 'http://localhost:4100/oauth/callback/linkedin',
    LINKEDIN_API_BASE: process.env.LINKEDIN_API_BASE ?? 'https://api.linkedin.com',
    LINKEDIN_SYNC_INTERVAL_MS: toInt(
      'LINKEDIN_SYNC_INTERVAL_MS',
      process.env.LINKEDIN_SYNC_INTERVAL_MS ?? String(60 * 60 * 1000)
    ),
    LINKEDIN_REQUEST_BUDGET_PER_SYNC: toInt(
      'LINKEDIN_REQUEST_BUDGET_PER_SYNC',
      process.env.LINKEDIN_REQUEST_BUDGET_PER_SYNC ?? '30'
    ),
    LINKEDIN_CONTACT_SYNC_LIMIT: toInt(
      'LINKEDIN_CONTACT_SYNC_LIMIT',
      process.env.LINKEDIN_CONTACT_SYNC_LIMIT ?? '25'
    ),
    LINKEDIN_ORGANIZATION_SYNC_LIMIT: toInt(
      'LINKEDIN_ORGANIZATION_SYNC_LIMIT',
      process.env.LINKEDIN_ORGANIZATION_SYNC_LIMIT ?? '10'
    ),
    LINKEDIN_MIN_REQUEST_INTERVAL_MS: toInt(
      'LINKEDIN_MIN_REQUEST_INTERVAL_MS',
      process.env.LINKEDIN_MIN_REQUEST_INTERVAL_MS ?? '500'
    ),
    NEO4J_URI: process.env.NEO4J_URI ?? null,
    NEO4J_USER: process.env.NEO4J_USER ?? 'neo4j',
    NEO4J_PASSWORD: process.env.NEO4J_PASSWORD ?? 'eletsos',
  };
}
