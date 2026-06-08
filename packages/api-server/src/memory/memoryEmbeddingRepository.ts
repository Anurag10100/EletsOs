import type pg from 'pg';

export interface MemoryEmbeddingChunk {
  chunkIndex: number;
  embedding: number[];
}

export async function replaceMemoryItemEmbeddings(
  pool: pg.Pool,
  memoryItemId: string,
  chunks: MemoryEmbeddingChunk[]
): Promise<void> {
  await pool.query(`DELETE FROM memory_item_embeddings WHERE memory_item_id = $1`, [memoryItemId]);

  for (const chunk of chunks) {
    const vectorLiteral = `[${chunk.embedding.join(',')}]`;
    await pool.query(
      `INSERT INTO memory_item_embeddings (memory_item_id, chunk_index, embedding)
       VALUES ($1, $2, $3::vector)
       ON CONFLICT (memory_item_id, chunk_index) DO UPDATE SET embedding = EXCLUDED.embedding`,
      [memoryItemId, chunk.chunkIndex, vectorLiteral]
    );
  }
}
