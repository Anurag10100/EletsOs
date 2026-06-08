import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPostgresPool, closePostgres } from './infra/postgres.js';
import { createNeo4jDriver, closeNeo4j } from './infra/neo4j.js';
import { createRedisClients, closeRedisClients } from './infra/redis.js';
import {
  createGraphIngestionConsumer,
  createRedisConnectionOptions,
} from './integrations/graphIngestionConsumer.js';
import { ConnectionManager } from './ws/connectionManager.js';
import { createEscalationNotifier } from './apm/escalationNotifier.js';
import { createPortfolioEventConsumer } from './portfolio/portfolioEventConsumer.js';
import { startRiskDetectionScheduler } from './apm/riskScheduler.js';
import { createOpportunityNotifier } from './opportunities/opportunityNotifier.js';
import { attachWebSocketServer } from './ws/createWebSocketServer.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const postgres = createPostgresPool(env.DATABASE_URL);
  const neo4j = createNeo4jDriver(env.NEO4J_URI, env.NEO4J_USER, env.NEO4J_PASSWORD);
  const redis = createRedisClients(env.REDIS_URL, env.REDIS_CACHE_URL);
  const connectionManager = new ConnectionManager();
  const ingestionConsumer = createGraphIngestionConsumer(createRedisConnectionOptions(env.REDIS_URL), {
    neo4j,
    postgres,
    redis,
    aiAgentServiceUrl: env.AI_AGENT_SERVICE_URL,
  });

  const app = createApp({ env, postgres, neo4j, redis });
  const server = createServer(app);
  const { stopFanout } = attachWebSocketServer(
    server,
    env,
    connectionManager,
    redis.subscriber
  );
  const opportunityNotifier = createOpportunityNotifier(env.REDIS_CACHE_URL, {
    postgres,
    redisCache: redis.cache,
  });
  const escalationNotifier = createEscalationNotifier(env.REDIS_CACHE_URL, {
    postgres,
    redisCache: redis.cache,
    reescalationIntervalMs: env.RISK_REESCALATION_INTERVAL_MS,
  });
  const portfolioEventConsumer = createPortfolioEventConsumer(env.REDIS_CACHE_URL, {
    postgres,
    redisCache: redis.cache,
    cacheTtlSeconds: env.PORTFOLIO_CACHE_TTL_SECONDS,
    overCommitmentThreshold: env.RESOURCE_OVERCOMMITMENT_THRESHOLD,
    riskThresholdRatio: env.PORTFOLIO_RISK_THRESHOLD_RATIO,
  });
  const riskScheduler =
    env.NODE_ENV === 'test'
      ? { stop: () => undefined }
      : startRiskDetectionScheduler(postgres, redis.cache, env.RISK_DETECTION_INTERVAL_MS);

  server.listen(env.PORT, () => {
    console.log(
      `[api-server] listening on port ${env.PORT} (${env.NODE_ENV}); WebSocket at /ws; graph ingestion on integration-data; opportunity notifier on eletsos:opportunity:events; risk detection every ${env.RISK_DETECTION_INTERVAL_MS}ms`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[api-server] ${signal} received, shutting down`);
    connectionManager.closeAll();
    await stopFanout();
    await opportunityNotifier.close();
    await escalationNotifier.close();
    await portfolioEventConsumer.close();
    riskScheduler.stop();
    await ingestionConsumer.close();
    server.close();
    await closePostgres(postgres);
    await closeNeo4j(neo4j);
    await closeRedisClients(redis);
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

main().catch((err) => {
  console.error('[api-server] fatal startup error', err);
  process.exit(1);
});
