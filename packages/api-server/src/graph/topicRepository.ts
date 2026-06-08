import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import { AppError } from '../errors/AppError.js';
import type { TopicNode } from './types.js';
import { mapTopic, withNeo4jSession } from './types.js';

export async function listTopics(driver: Driver): Promise<TopicNode[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (t:Topic)
       RETURN t
       ORDER BY t.name`
    );
    return result.records.map((record) => mapTopic(record));
  });
}

export async function getTopicById(driver: Driver, id: string): Promise<TopicNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(`MATCH (t:Topic {id: $id}) RETURN t`, { id });
    const record = result.records[0];
    return record ? mapTopic(record) : null;
  });
}

export async function createTopic(driver: Driver, name: string): Promise<TopicNode> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MERGE (t:Topic {name: $name})
       ON CREATE SET t.id = $id, t.createdAt = datetime()
       RETURN t`,
      { name: name.trim(), id: randomUUID() }
    );
    return mapTopic(result.records[0]!);
  });
}

export async function listTopicsForNode(driver: Driver, nodeId: string): Promise<TopicNode[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (n {id: $nodeId})-[:TAGGED_WITH]->(t:Topic)
       RETURN t
       ORDER BY t.name`,
      { nodeId }
    );
    return result.records.map((record) => mapTopic(record));
  });
}

export async function assignTopicTag(
  driver: Driver,
  nodeId: string,
  topicId: string
): Promise<void> {
  await withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (n {id: $nodeId})
       MATCH (t:Topic {id: $topicId})
       WHERE n:Person OR n:Organization
       MERGE (n)-[:TAGGED_WITH]->(t)
       RETURN n, t`,
      { nodeId, topicId }
    );
    if (result.records.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Entity or topic not found');
    }
  });
}

export async function removeTopicTag(
  driver: Driver,
  nodeId: string,
  topicId: string
): Promise<boolean> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (n {id: $nodeId})-[r:TAGGED_WITH]->(t:Topic {id: $topicId})
       DELETE r
       RETURN count(r) AS deleted`,
      { nodeId, topicId }
    );
    return Number(result.records[0]?.get('deleted') ?? 0) > 0;
  });
}
