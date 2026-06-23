/**
 * Ingestion Service
 * Orchestrates the full repository ingestion pipeline:
 * Validate → Fetch Metadata → Fetch Files → Parse → Chunk → Embed
 */
import { query } from '../config/database.js';
import * as github from './githubService.js';
import { parseFile } from './parserService.js';
import { chunkFile, getChunkStats } from './chunkerService.js';
import { embedAndStoreChunks } from './embeddingService.js';

/**
 * Ingest a GitHub repository through the full pipeline.
 * @param {string} githubUrl - GitHub repository URL
 * @returns {Promise<Object>} Repository record
 */
export async function ingestRepository(githubUrl) {
  // 1. Parse and validate URL
  const parsed = github.parseGitHubUrl(githubUrl);
  if (!parsed) {
    throw Object.assign(new Error('Invalid GitHub repository URL'), { status: 400 });
  }

  const { owner, repo } = parsed;

  // Check if already ingested
  const existing = await query(
    'SELECT id, status FROM repositories WHERE github_url = $1',
    [githubUrl]
  );
  if (existing.rows.length > 0) {
    const existingRepo = existing.rows[0];
    if (existingRepo.status === 'ready') {
      return { id: existingRepo.id, message: 'Repository already ingested', existing: true };
    }
    // Re-ingest if previous attempt failed
    await query('DELETE FROM repositories WHERE id = $1', [existingRepo.id]);
  }

  // 2. Fetch repository metadata
  console.log(`📦 Fetching metadata for ${owner}/${repo}...`);
  const metadata = await github.fetchRepoMetadata(owner, repo);
  const languages = await github.fetchLanguages(owner, repo);

  // 3. Create repository record
  const repoResult = await query(
    `INSERT INTO repositories (name, owner, github_url, description, default_branch, languages, stars, forks, status, ingestion_progress, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ingesting', $9, $10)
     RETURNING id`,
    [
      metadata.name, metadata.owner, githubUrl,
      metadata.description, metadata.defaultBranch,
      JSON.stringify(languages), metadata.stars, metadata.forks,
      JSON.stringify({ phase: 'fetching_files', current: 0, total: 0 }),
      JSON.stringify({ topics: metadata.topics, size: metadata.size }),
    ]
  );
  const repositoryId = repoResult.rows[0].id;

  // Run the rest of the pipeline asynchronously
  processRepositoryAsync(repositoryId, owner, repo, metadata.defaultBranch).catch((err) => {
    console.error(`❌ Pipeline failed for ${owner}/${repo}:`, err.message);
    updateStatus(repositoryId, 'error', { phase: 'error', error: err.message });
  });

  return { id: repositoryId, message: 'Ingestion started', existing: false };
}

/**
 * Process repository asynchronously through the full pipeline.
 */
async function processRepositoryAsync(repositoryId, owner, repo, branch) {
  try {
    // 4. Fetch file tree
    console.log(`🌳 Fetching file tree...`);
    const tree = await github.fetchRepoTree(owner, repo, branch);
    console.log(`   Found ${tree.length} source files`);

    await updateStatus(repositoryId, 'ingesting', {
      phase: 'fetching_content', current: 0, total: tree.length,
    });

    // 5. Batch fetch file contents
    console.log(`📄 Fetching file contents...`);
    const files = await github.batchFetchFiles(owner, repo, tree, 5, (current, total) => {
      if (current % 10 === 0) {
        updateStatus(repositoryId, 'ingesting', { phase: 'fetching_content', current, total });
      }
    });
    console.log(`   Fetched ${files.length} files`);

    // Update file count
    await query('UPDATE repositories SET file_count = $1 WHERE id = $2', [files.length, repositoryId]);

    // 6. Store files and parse them
    console.log(`🔍 Parsing files...`);
    await updateStatus(repositoryId, 'parsing', { phase: 'parsing', current: 0, total: files.length });

    const allChunks = [];
    let parsedCount = 0;

    for (const file of files) {
      // Store file in database
      const fileResult = await query(
        `INSERT INTO files (repository_id, path, content, language, size_bytes, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (repository_id, path) DO UPDATE SET content = $3, language = $4, size_bytes = $5
         RETURNING id`,
        [repositoryId, file.path, file.content, file.language, file.size, JSON.stringify({})]
      );
      const fileId = fileResult.rows[0].id;

      // Parse file
      const parsed = parseFile(file.content, file.language, file.path);

      // Update file with parsed info
      await query(
        `UPDATE files SET imports = $1, exports = $2, classes = $3, functions = $4, dependencies = $5
         WHERE id = $6`,
        [
          JSON.stringify(parsed.imports),
          JSON.stringify(parsed.exports),
          JSON.stringify(parsed.classes.map((c) => ({ name: c.name, methods: c.methods?.map((m) => m.name) }))),
          JSON.stringify(parsed.functions.map((f) => ({ name: f.name, params: f.params }))),
          JSON.stringify(parsed.dependencies),
          fileId,
        ]
      );

      // Chunk file
      const chunks = chunkFile(parsed, file.content, fileId, repositoryId);
      allChunks.push(...chunks);

      parsedCount++;
      if (parsedCount % 20 === 0) {
        await updateStatus(repositoryId, 'parsing', { phase: 'parsing', current: parsedCount, total: files.length });
      }
    }

    console.log(`   Created ${allChunks.length} chunks`);
    const stats = getChunkStats(allChunks);
    console.log(`   Chunk stats:`, stats);

    // 7. Store chunks
    console.log(`💾 Storing chunks...`);
    const storedChunks = [];
    for (const chunk of allChunks) {
      const result = await query(
        `INSERT INTO chunks (repository_id, file_id, content, chunk_type, name, language, start_line, end_line, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          chunk.repository_id, chunk.file_id, chunk.content,
          chunk.chunk_type, chunk.name, chunk.language,
          chunk.start_line, chunk.end_line,
          JSON.stringify(chunk.metadata),
        ]
      );
      storedChunks.push({ id: result.rows[0].id, content: chunk.content });
    }

    // 8. Generate embeddings
    console.log(`🧠 Generating embeddings for ${storedChunks.length} chunks...`);
    await updateStatus(repositoryId, 'embedding', { phase: 'embedding', current: 0, total: storedChunks.length });

    await embedAndStoreChunks(storedChunks, (current, total) => {
      if (current % 10 === 0) {
        updateStatus(repositoryId, 'embedding', { phase: 'embedding', current, total });
      }
    });

    // 9. Done!
    await updateStatus(repositoryId, 'ready', { phase: 'complete', current: storedChunks.length, total: storedChunks.length });
    console.log(`✅ Repository ${owner}/${repo} ingested successfully!`);

  } catch (err) {
    console.error(`❌ Ingestion failed:`, err.message);
    await updateStatus(repositoryId, 'error', { phase: 'error', error: err.message });
    throw err;
  }
}

/**
 * Update repository status and progress.
 */
async function updateStatus(repositoryId, status, progress) {
  await query(
    'UPDATE repositories SET status = $1, ingestion_progress = $2, updated_at = NOW() WHERE id = $3',
    [status, JSON.stringify(progress), repositoryId]
  );
}

/**
 * Get repository with full statistics.
 */
export async function getRepositoryDetails(repositoryId) {
  const repoResult = await query('SELECT * FROM repositories WHERE id = $1', [repositoryId]);
  if (repoResult.rows.length === 0) return null;

  const repo = repoResult.rows[0];

  // Get stats
  const [fileStats, chunkStats, questionStats] = await Promise.all([
    query(
      `SELECT
        COUNT(*) as total_files,
        COUNT(DISTINCT language) as language_count,
        COALESCE(SUM(size_bytes), 0) as total_size,
        COALESCE(SUM(jsonb_array_length(COALESCE(functions, '[]'::jsonb))), 0) as total_functions,
        COALESCE(SUM(jsonb_array_length(COALESCE(classes, '[]'::jsonb))), 0) as total_classes
      FROM files WHERE repository_id = $1`,
      [repositoryId]
    ),
    query('SELECT COUNT(*) as total_chunks FROM chunks WHERE repository_id = $1', [repositoryId]),
    query('SELECT COUNT(*) as total_questions FROM questions WHERE repository_id = $1', [repositoryId]),
  ]);

  return {
    ...repo,
    stats: {
      totalFiles: parseInt(fileStats.rows[0].total_files),
      languageCount: parseInt(fileStats.rows[0].language_count),
      totalSize: parseInt(fileStats.rows[0].total_size),
      totalFunctions: parseInt(fileStats.rows[0].total_functions),
      totalClasses: parseInt(fileStats.rows[0].total_classes),
      totalChunks: parseInt(chunkStats.rows[0].total_chunks),
      totalQuestions: parseInt(questionStats.rows[0].total_questions),
    },
  };
}

/**
 * Get the largest files in a repository.
 */
export async function getLargestFiles(repositoryId, limit = 10) {
  const result = await query(
    `SELECT path, language, size_bytes,
            jsonb_array_length(COALESCE(functions, '[]'::jsonb)) as function_count,
            jsonb_array_length(COALESCE(classes, '[]'::jsonb)) as class_count
     FROM files WHERE repository_id = $1
     ORDER BY size_bytes DESC LIMIT $2`,
    [repositoryId, limit]
  );
  return result.rows;
}

/**
 * Get the most imported files in a repository.
 */
export async function getMostImportedFiles(repositoryId, limit = 10) {
  const result = await query(
    `SELECT f.path, f.language, COUNT(DISTINCT f2.id) as import_count
     FROM files f
     JOIN files f2 ON f2.repository_id = f.repository_id
     WHERE f.repository_id = $1
       AND f2.dependencies::text LIKE '%' || split_part(f.path, '/', array_length(string_to_array(f.path, '/'), 1)) || '%'
     GROUP BY f.id, f.path, f.language
     ORDER BY import_count DESC
     LIMIT $2`,
    [repositoryId, limit]
  );
  return result.rows;
}

/**
 * Get language distribution for a repository.
 */
export async function getLanguageDistribution(repositoryId) {
  const result = await query(
    `SELECT language, COUNT(*) as count, COALESCE(SUM(size_bytes), 0) as total_bytes
     FROM files WHERE repository_id = $1 AND language IS NOT NULL
     GROUP BY language ORDER BY count DESC`,
    [repositoryId]
  );
  return result.rows;
}
