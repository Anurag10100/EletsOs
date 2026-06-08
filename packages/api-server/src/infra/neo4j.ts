import neo4j, { type Driver } from 'neo4j-driver';

export function createNeo4jDriver(uri: string, user: string, password: string): Driver {
  return neo4j.driver(uri, neo4j.auth.basic(user, password));
}

export async function checkNeo4j(driver: Driver): Promise<boolean> {
  try {
    await driver.verifyConnectivity();
    return true;
  } catch {
    return false;
  }
}

export async function closeNeo4j(driver: Driver): Promise<void> {
  await driver.close();
}
