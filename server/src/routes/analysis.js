/**
 * Analysis Routes
 * Architecture, dependencies, technology detection, and documentation endpoints.
 */
import { Router } from 'express';
import { asyncHandler, createError } from '../middleware/errorHandler.js';
import { analyzeArchitecture } from '../services/architectureService.js';
import { buildDependencyGraph, getFileImpact } from '../services/dependencyService.js';
import { detectTechnologies } from '../services/techDetectionService.js';
import { generateDocumentation } from '../services/docGeneratorService.js';

const router = Router();

/**
 * GET /api/repositories/:id/architecture
 * Get architecture analysis.
 */
router.get('/:id/architecture', asyncHandler(async (req, res) => {
  const architecture = await analyzeArchitecture(req.params.id);
  res.json(architecture);
}));

/**
 * GET /api/repositories/:id/dependencies
 * Get dependency graph.
 */
router.get('/:id/dependencies', asyncHandler(async (req, res) => {
  const graph = await buildDependencyGraph(req.params.id);
  res.json(graph);
}));

/**
 * GET /api/repositories/:id/dependencies/impact
 * Get file impact analysis.
 */
router.get('/:id/dependencies/impact', asyncHandler(async (req, res) => {
  const { file } = req.query;
  if (!file) throw createError(400, 'File path is required (use ?file=path/to/file)');

  const impact = await getFileImpact(req.params.id, file);
  res.json(impact);
}));

/**
 * GET /api/repositories/:id/technologies
 * Get detected technologies.
 */
router.get('/:id/technologies', asyncHandler(async (req, res) => {
  const tech = await detectTechnologies(req.params.id);
  res.json(tech);
}));

/**
 * POST /api/repositories/:id/documentation
 * Generate documentation.
 */
router.post('/:id/documentation', asyncHandler(async (req, res) => {
  const { type = 'readme' } = req.body;
  const validTypes = ['readme', 'architecture', 'onboarding', 'api'];

  if (!validTypes.includes(type)) {
    throw createError(400, `Invalid doc type. Must be one of: ${validTypes.join(', ')}`);
  }

  const doc = await generateDocumentation(req.params.id, type);
  res.json(doc);
}));

export default router;
