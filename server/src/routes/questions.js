/**
 * Question Routes
 * RAG-powered question answering endpoints.
 */
import { Router } from 'express';
import { asyncHandler, createError } from '../middleware/errorHandler.js';
import { answerQuestion, getQuestionHistory, getSuggestedQuestions } from '../services/ragService.js';

const router = Router();

/**
 * POST /api/repositories/:id/ask
 * Ask a question about a repository.
 */
router.post('/:id/ask', asyncHandler(async (req, res) => {
  const { question } = req.body;

  if (!question || question.trim().length === 0) {
    throw createError(400, 'Question is required');
  }

  const result = await answerQuestion(req.params.id, question.trim());
  res.json(result);
}));

/**
 * GET /api/repositories/:id/questions
 * Get question history.
 */
router.get('/:id/questions', asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit || '50', 10);
  const history = await getQuestionHistory(req.params.id, limit);
  res.json(history);
}));

/**
 * GET /api/repositories/:id/suggestions
 * Get suggested questions.
 */
router.get('/:id/suggestions', asyncHandler(async (req, res) => {
  const suggestions = await getSuggestedQuestions(req.params.id);
  res.json(suggestions);
}));

export default router;
