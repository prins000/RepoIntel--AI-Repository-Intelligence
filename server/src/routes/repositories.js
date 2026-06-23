/**
 * Repository Routes
 * CRUD operations and ingestion endpoints.
 */
import { Router } from 'express';
import { asyncHandler, createError } from '../middleware/errorHandler.js';
import { query } from '../config/database.js';
import { ingestRepository, getRepositoryDetails, getLargestFiles, getMostImportedFiles, getLanguageDistribution } from '../services/ingestionService.js';

const router = Router();

/**
 * POST /api/repositories
 * Ingest a new GitHub repository.
 */
router.post('/', asyncHandler(async (req, res) => {
  const { url } = req.body;

  if (!url) {
    throw createError(400, 'GitHub repository URL is required');
  }

  const result = await ingestRepository(url);
  res.status(result.existing ? 200 : 201).json(result);
}));

/**
 * GET /api/repositories
 * List all ingested repositories.
 */
router.get('/', asyncHandler(async (_req, res) => {
  const result = await query(
    `SELECT id, name, owner, github_url, description, languages, stars, forks,
            file_count, status, ingestion_progress, created_at, updated_at
     FROM repositories ORDER BY created_at DESC`
  );
  res.json(result.rows);
}));

/**
 * GET /api/repositories/:id
 * Get repository details with statistics.
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const repo = await getRepositoryDetails(req.params.id);
  if (!repo) throw createError(404, 'Repository not found');
  res.json(repo);
}));

/**
 * GET /api/repositories/:id/status
 * Get repository ingestion status.
 */
router.get('/:id/status', asyncHandler(async (req, res) => {
  const result = await query(
    'SELECT status, ingestion_progress, updated_at FROM repositories WHERE id = $1',
    [req.params.id]
  );
  if (result.rows.length === 0) throw createError(404, 'Repository not found');
  res.json(result.rows[0]);
}));

/**
 * GET /api/repositories/:id/files
 * Get repository files.
 */
router.get('/:id/files', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, path, language, size_bytes,
            jsonb_array_length(COALESCE(functions, '[]'::jsonb)) as function_count,
            jsonb_array_length(COALESCE(classes, '[]'::jsonb)) as class_count,
            dependencies
     FROM files WHERE repository_id = $1 ORDER BY path`,
    [req.params.id]
  );
  res.json(result.rows);
}));

/**
 * GET /api/repositories/:id/stats
 * Get repository statistics.
 */
router.get('/:id/stats', asyncHandler(async (req, res) => {
  const repoId = req.params.id;

  const [largest, mostImported, langDist] = await Promise.all([
    getLargestFiles(repoId),
    getMostImportedFiles(repoId),
    getLanguageDistribution(repoId),
  ]);

  res.json({
    largestFiles: largest,
    mostImportedFiles: mostImported,
    languageDistribution: langDist,
  });
}));

/**
 * DELETE /api/repositories/:id
 * Delete a repository and all associated data.
 */
router.delete('/:id', asyncHandler(async (req, res) => {
  const result = await query('DELETE FROM repositories WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rows.length === 0) throw createError(404, 'Repository not found');
  res.json({ message: 'Repository deleted successfully' });
}));

export default router;
