import neo4j, { type Driver } from 'neo4j-driver';
import type { IntegrationWorkerEnv } from '../config/env.js';

export function createNeo4jDriver(env: IntegrationWorkerEnv): Driver | null {
  if (!env.NEO4J_URI) {
    return null;
  }
  return neo4j.driver(env.NEO4J_URI, neo4j.auth.basic(env.NEO4J_USER, env.NEO4J_PASSWORD));
}

export async function closeNeo4j(driver: Driver | null): Promise<void> {
  if (driver) {
    await driver.close();
  }
}
