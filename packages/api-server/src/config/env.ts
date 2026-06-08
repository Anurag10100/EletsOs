/**
 * Centralized, fail-fast environment loading for the API Server.
 * Later work orders extend this schema rather than reading process.env directly.
 */

export interface ApiServerEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  NEO4J_URI: string;
  NEO4J_USER: string;
  NEO4J_PASSWORD: string;
  /** Redis DB 0 — durable job queues. */
  REDIS_URL: string;
  /** Redis DB 1 — cache + WebSocket pub/sub fan-out. */
  REDIS_CACHE_URL: string;
  /** Comma-separated CIDR blocks allowed to call /internal/* routes. */
  INTERNAL_ALLOWED_CIDRS: string[];
  /** Comma-separated browser origins allowed for credentialed CORS. */
  CORS_ORIGINS: string[];
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  JWT_REFRESH_TTL_SECONDS: number;
  /** Directory for uploaded memory item files. */
  MEMORY_UPLOAD_DIR: string;
  /** Maximum upload size in bytes (default 50 MB). */
  MEMORY_MAX_UPLOAD_BYTES: number;
  /** Base URL for the AI Agent Service job submission API. */
  AI_AGENT_SERVICE_URL: string;
  /** Sync knowledge query timeout before falling back to async agent jobs (ms). */
  KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS: number;
  /** Risk detection scheduler interval (default: hourly). */
  RISK_DETECTION_INTERVAL_MS: number;
  /** Re-escalation interval for unacknowledged risk flags (default: 24h). */
  RISK_REESCALATION_INTERVAL_MS: number;
  /** Portfolio dashboard cache TTL (default: 60s). */
  PORTFOLIO_CACHE_TTL_SECONDS: number;
  /** Revenue at-risk threshold for portfolio cards (default: 0.7). */
  PORTFOLIO_RISK_THRESHOLD_RATIO: number;
  /** Open-task count above which a team member is flagged over-committed. */
  RESOURCE_OVERCOMMITMENT_THRESHOLD: number;
  /** Public base URL for the Integration Worker (OAuth + webhooks). */
  INTEGRATION_WORKER_PUBLIC_URL: string;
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

const DEFAULT_INTERNAL_CIDRS = [
  '127.0.0.1/32',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
];

const DEFAULT_CORS_ORIGINS = ['http://localhost:5173', 'http://localhost:5174'];

export function loadEnv(): ApiServerEnv {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as ApiServerEnv['NODE_ENV'];
  const internalRaw = process.env.INTERNAL_ALLOWED_CIDRS;
  const corsRaw = process.env.CORS_ORIGINS;

  return {
    NODE_ENV: nodeEnv,
    PORT: toInt('PORT', process.env.PORT ?? '4000'),
    DATABASE_URL: required(
      'DATABASE_URL',
      'postgresql://eletsos:eletsos@localhost:5432/eletsos'
    ),
    NEO4J_URI: required('NEO4J_URI', 'bolt://localhost:7687'),
    NEO4J_USER: required('NEO4J_USER', 'neo4j'),
    NEO4J_PASSWORD: required('NEO4J_PASSWORD', 'eletsos_dev_password'),
    REDIS_URL: required('REDIS_URL', 'redis://localhost:6379/0'),
    REDIS_CACHE_URL: required('REDIS_CACHE_URL', 'redis://localhost:6379/1'),
    INTERNAL_ALLOWED_CIDRS: internalRaw
      ? internalRaw.split(',').map((c) => c.trim()).filter(Boolean)
      : DEFAULT_INTERNAL_CIDRS,
    CORS_ORIGINS: corsRaw
      ? corsRaw.split(',').map((c) => c.trim()).filter(Boolean)
      : DEFAULT_CORS_ORIGINS,
    JWT_ACCESS_SECRET: required(
      'JWT_ACCESS_SECRET',
      'dev_jwt_access_secret_change_me_32_chars_min'
    ),
    JWT_REFRESH_SECRET: required(
      'JWT_REFRESH_SECRET',
      'dev_jwt_refresh_secret_change_me_32_chars_min'
    ),
    JWT_ACCESS_TTL_SECONDS: toInt(
      'JWT_ACCESS_TTL_SECONDS',
      process.env.JWT_ACCESS_TTL_SECONDS ?? '900'
    ),
    JWT_REFRESH_TTL_SECONDS: toInt(
      'JWT_REFRESH_TTL_SECONDS',
      process.env.JWT_REFRESH_TTL_SECONDS ?? '604800'
    ),
    MEMORY_UPLOAD_DIR: required('MEMORY_UPLOAD_DIR', './uploads/memory'),
    MEMORY_MAX_UPLOAD_BYTES: toInt(
      'MEMORY_MAX_UPLOAD_BYTES',
      process.env.MEMORY_MAX_UPLOAD_BYTES ?? String(50 * 1024 * 1024)
    ),
    AI_AGENT_SERVICE_URL: required('AI_AGENT_SERVICE_URL', 'http://localhost:8000'),
    KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS: toInt(
      'KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS',
      process.env.KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS ?? '10000'
    ),
    RISK_DETECTION_INTERVAL_MS: toInt(
      'RISK_DETECTION_INTERVAL_MS',
      process.env.RISK_DETECTION_INTERVAL_MS ?? String(60 * 60 * 1000)
    ),
    RISK_REESCALATION_INTERVAL_MS: toInt(
      'RISK_REESCALATION_INTERVAL_MS',
      process.env.RISK_REESCALATION_INTERVAL_MS ?? String(24 * 60 * 60 * 1000)
    ),
    PORTFOLIO_CACHE_TTL_SECONDS: toInt(
      'PORTFOLIO_CACHE_TTL_SECONDS',
      process.env.PORTFOLIO_CACHE_TTL_SECONDS ?? '60'
    ),
    PORTFOLIO_RISK_THRESHOLD_RATIO: Number(
      process.env.PORTFOLIO_RISK_THRESHOLD_RATIO ?? '0.7'
    ),
    RESOURCE_OVERCOMMITMENT_THRESHOLD: toInt(
      'RESOURCE_OVERCOMMITMENT_THRESHOLD',
      process.env.RESOURCE_OVERCOMMITMENT_THRESHOLD ?? '12'
    ),
    INTEGRATION_WORKER_PUBLIC_URL: required(
      'INTEGRATION_WORKER_PUBLIC_URL',
      'http://localhost:4100'
    ),
  };
}
