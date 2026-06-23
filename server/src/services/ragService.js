/**
 * RAG (Retrieval-Augmented Generation) Service
 * Answers questions about repositories using context from vector search.
 */
import { GoogleGenAI } from '@google/genai';
import env from '../config/env.js';
import { query } from '../config/database.js';
import { hybridSearch } from './embeddingService.js';
import { extractText } from './geminiUtils.js';

const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
const LLM_MODEL = 'gemini-2.5-flash';

/**
 * Answer a question about a repository using RAG.
 * @param {string} repositoryId - Repository UUID
 * @param {string} question - User's question
 * @returns {Promise<Object>} Answer with context references
 */
export async function answerQuestion(repositoryId, question) {
  // 1. Retrieve relevant chunks via hybrid search
  let relevantChunks = [];
  try {
    relevantChunks = await hybridSearch(question, repositoryId, 8);
  } catch (searchErr) {
    console.warn('⚠️  Hybrid search failed, falling back to direct LLM:', searchErr.message);
    // Fall back to answering without code context
  }

  // 2. Get repository info
  const repoResult = await query('SELECT name, owner, description, languages FROM repositories WHERE id = $1', [repositoryId]);
  if (repoResult.rows.length === 0) {
    throw new Error('Repository not found');
  }
  const repo = repoResult.rows[0];

  // 3. Build context from retrieved chunks (if any)
  let context = '';
  if (relevantChunks.length > 0) {
    context = relevantChunks
      .map((chunk, i) => {
        return `--- Source ${i + 1}: ${chunk.file_path} (${chunk.chunk_type}: ${chunk.name || 'module'}) ---\n${chunk.content}\n`;
      })
      .join('\n');
  }

  // 4. Build prompt
  const systemPrompt = `You are an expert code analyst helping developers understand the "${repo.owner}/${repo.name}" repository.
${repo.description ? `Repository description: ${repo.description}` : ''}
Languages: ${Object.keys(repo.languages || {}).join(', ')}

INSTRUCTIONS:
- Answer questions using the provided code context below (if available).
- If no code context is provided, give a general answer based on what you know about the repository.
- Always reference specific file paths and function/class names in your answers when context is available.
- Use code blocks with proper syntax highlighting when showing code.
- If the context doesn't contain enough information, say so honestly.
- Be concise but thorough. Explain the "why" not just the "what".
- Format your response in markdown for readability.`;

  const userPrompt = context
    ? `## Code Context\n\n${context}\n\n## Question\n\n${question}\n\nPlease provide a detailed answer based on the code context above.`
    : `## Question\n\n${question}\n\nNote: No code context was available for this query. Please provide a general answer about this repository based on what you can infer.`;

  // 5. Generate answer using Gemini
  try {
    const response = await ai.models.generateContent({
      model: LLM_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.3,
        maxOutputTokens: 4096,
      },
    });

    const answer = extractText(response) || 'Unable to generate a response.';

    // 6. Store Q&A in database
    const contextRefs = relevantChunks.map((c) => ({
      chunkId: c.id,
      filePath: c.file_path,
      chunkType: c.chunk_type,
      name: c.name,
      similarity: parseFloat(c.score || c.similarity || 0),
    }));

    await query(
      `INSERT INTO questions (repository_id, question, answer, context_chunks, model_used)
       VALUES ($1, $2, $3, $4, $5)`,
      [repositoryId, question, answer, JSON.stringify(contextRefs), LLM_MODEL]
    );

    return {
      answer,
      chunks: contextRefs,
      model: LLM_MODEL,
    };
  } catch (llmErr) {
    console.error('❌ LLM generation failed:', llmErr.message);
    throw new Error(`AI generation failed: ${llmErr.message}`);
  }
}

/**
 * Get question history for a repository.
 */
export async function getQuestionHistory(repositoryId, limit = 50) {
  const result = await query(
    `SELECT id, question, answer, context_chunks, model_used, created_at
     FROM questions
     WHERE repository_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [repositoryId, limit]
  );
  return result.rows;
}

/**
 * Get suggested questions based on repository content.
 */
export async function getSuggestedQuestions(repositoryId) {
  const repoResult = await query(
    'SELECT name, owner, languages, metadata FROM repositories WHERE id = $1',
    [repositoryId]
  );
  if (repoResult.rows.length === 0) return [];

  const repo = repoResult.rows[0];
  const langs = Object.keys(repo.languages || {});

  // Generate contextual suggestions based on detected languages and patterns
  const suggestions = [
    'What is the overall architecture of this project?',
    'How is the project structured and organized?',
    'What are the main entry points of this application?',
  ];

  if (langs.includes('JavaScript') || langs.includes('TypeScript')) {
    suggestions.push(
      'How does authentication work in this project?',
      'What API routes are defined and what do they do?',
      'How is state management implemented?'
    );
  }

  if (langs.includes('Python')) {
    suggestions.push(
      'What are the main modules and their purposes?',
      'How are database models defined?',
      'What external APIs or services are used?'
    );
  }

  suggestions.push(
    'What are the most important files in this codebase?',
    'How is error handling implemented?',
    'What testing patterns are used?'
  );

  return suggestions.slice(0, 8);
}
