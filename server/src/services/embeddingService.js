/**
 * Embedding Service
 * Generates vector embeddings using Gemini API and stores them in pgvector.
 */
import { GoogleGenAI } from '@google/genai';
import env from '../config/env.js';
import { query } from '../config/database.js';
import { extractEmbedding } from './geminiUtils.js';

const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIMENSIONS = 768;
const BATCH_SIZE = 50;

/**
 * Generate an embedding for a single text.
 * @param {string} text
 * @returns {Promise<number[]>}
 */
export async function generateEmbedding(text) {
  if (!text || text.trim().length === 0) {
    throw new Error('Cannot generate embedding for empty text');
  }

  // Truncate very long texts to avoid API limits
  const truncated = text.length > 10000 ? text.substring(0, 10000) : text;

  try {
    const result = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: truncated,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    return extractEmbedding(result);
  } catch (err) {
    console.error(`❌ Embedding API error: ${err.message}`);
    throw err;
  }
}

/**
 * Generate embeddings for a batch of texts.
 * @param {string[]} texts
 * @param {Function} [onProgress] - Progress callback (completed, total)
 * @returns {Promise<number[][]>}
 */
export async function generateBatchEmbeddings(texts, onProgress) {
  const embeddings = [];
  let completed = 0;

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);

    // Process batch items individually (Gemini embedContent is per-text)
    const batchResults = await Promise.all(
      batch.map(async (text) => {
        try {
          const embedding = await generateEmbedding(text);
          completed++;
          if (onProgress) onProgress(completed, texts.length);
          return embedding;
        } catch (err) {
          console.warn(`⚠️  Embedding failed for text (${text.substring(0, 50)}...): ${err.message}`);
          completed++;
          if (onProgress) onProgress(completed, texts.length);
          return null;
        }
      })
    );

    embeddings.push(...batchResults);

    // Rate limit pause between batches
    if (i + BATCH_SIZE < texts.length) {
      await sleep(500);
    }
  }

  return embeddings;
}

/**
 * Generate and store embeddings for chunks in the database.
 * @param {Array} chunks - Chunk objects with id and content
 * @param {Function} [onProgress] - Progress callback
 */
export async function embedAndStoreChunks(chunks, onProgress) {
  let completed = 0;
  const total = chunks.length;

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);

    for (const chunk of batch) {
      try {
        const embedding = await generateEmbedding(chunk.content);

        // Store embedding as pgvector format
        await query(
          `UPDATE chunks SET embedding = $1::vector WHERE id = $2`,
          [`[${embedding.join(',')}]`, chunk.id]
        );

        completed++;
        if (onProgress) onProgress(completed, total);
      } catch (err) {
        console.warn(`⚠️  Failed to embed chunk ${chunk.id}: ${err.message}`);
        completed++;
        if (onProgress) onProgress(completed, total);
      }
    }

    // Rate limit pause between batches
    if (i + BATCH_SIZE < chunks.length) {
      await sleep(1000);
    }
  }

  console.log(`✅ Embedded ${completed}/${total} chunks`);
}

/**
 * Perform vector similarity search.
 * @param {string} queryText - User query text
 * @param {string} repositoryId - Repository UUID
 * @param {number} [limit=10] - Number of results
 * @returns {Promise<Array>} Matching chunks with similarity scores
 */
export async function similaritySearch(queryText, repositoryId, limit = 10) {
  const queryEmbedding = await generateEmbedding(queryText);
  const embeddingStr = `[${queryEmbedding.join(',')}]`;

  const result = await query(
    `SELECT
        c.id, c.content, c.chunk_type, c.name, c.language,
        c.start_line, c.end_line, c.metadata,
        f.path AS file_path,
        1 - (c.embedding <=> $1::vector) AS similarity
      FROM chunks c
      JOIN files f ON c.file_id = f.id
      WHERE c.repository_id = $2
        AND c.embedding IS NOT NULL
      ORDER BY c.embedding <=> $1::vector
      LIMIT $3`,
    [embeddingStr, repositoryId, limit]
  );

  return result.rows;
}

/**
 * Perform hybrid search combining vector similarity and full-text search.
 * @param {string} queryText
 * @param {string} repositoryId
 * @param {number} [limit=10]
 * @returns {Promise<Array>}
 */
export async function hybridSearch(queryText, repositoryId, limit = 10) {
  const queryEmbedding = await generateEmbedding(queryText);
  const embeddingStr = `[${queryEmbedding.join(',')}]`;

  const result = await query(
    `SELECT
        c.id, c.content, c.chunk_type, c.name, c.language,
        c.start_line, c.end_line, c.metadata,
        f.path AS file_path,
        (0.7 * (1 - (c.embedding <=> $1::vector)) +
         0.3 * COALESCE(ts_rank(c.content_tsv, plainto_tsquery('english', $3)), 0)) AS score
      FROM chunks c
      JOIN files f ON c.file_id = f.id
      WHERE c.repository_id = $2
        AND c.embedding IS NOT NULL
      ORDER BY score DESC
      LIMIT $4`,
    [embeddingStr, repositoryId, queryText, limit]
  );

  return result.rows;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
