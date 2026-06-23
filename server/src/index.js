import express from 'express';
import cors from 'cors';
import env from './config/env.js';
import { testConnection } from './config/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import repositoriesRouter from './routes/repositories.js';
import questionsRouter from './routes/questions.js';
import analysisRouter from './routes/analysis.js';

const app = express();

// ─── Middleware ──────────────────────────────────────
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, _res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// ─── Routes ─────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Gemini API diagnostic endpoint
app.get('/api/test-gemini', async (_req, res) => {
  const { GoogleGenAI } = await import('@google/genai');
  const results = { apiKeyFormat: '', embedding: null, generation: null };

  const key = env.geminiApiKey;
  results.apiKeyFormat = key
    ? `${key.substring(0, 4)}...${key.substring(key.length - 4)} (${key.length} chars)`
    : 'MISSING';

  const ai = new GoogleGenAI({ apiKey: key });

  // Test embedding
  try {
    const embedResult = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: 'Hello world test',
      config: { outputDimensionality: 768 },
    });
    // Dump the structure to understand the format
    const keys = Object.keys(embedResult || {});
    const embeddingKeys = embedResult.embedding ? Object.keys(embedResult.embedding) : [];
    results.embedding = {
      status: 'ok',
      topLevelKeys: keys,
      embeddingKeys: embeddingKeys,
      embeddingType: typeof embedResult.embedding,
      hasValues: !!embedResult.embedding?.values,
      valuesLength: embedResult.embedding?.values?.length || 0,
      raw: JSON.stringify(embedResult).substring(0, 500),
    };
  } catch (err) {
    results.embedding = { status: 'error', error: err.message };
  }

  // Test generation
  try {
    const genResult = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: 'Say hello in one word.',
      config: { maxOutputTokens: 10 },
    });
    const keys = Object.keys(genResult || {});
    results.generation = {
      status: 'ok',
      topLevelKeys: keys,
      hasText: !!genResult.text,
      textType: typeof genResult.text,
      raw: JSON.stringify(genResult).substring(0, 500),
    };
  } catch (err) {
    results.generation = { status: 'error', error: err.message };
  }

  res.json(results);
});

app.use('/api/repositories', repositoriesRouter);
app.use('/api/repositories', questionsRouter);
app.use('/api/repositories', analysisRouter);

// ─── Error handling ─────────────────────────────────
app.use(errorHandler);

// ─── Start Server ───────────────────────────────────
async function start() {
  const dbOk = await testConnection();
  if (!dbOk) {
    console.error('⚠️  Server starting without database connection.');
    console.error('   Run: npm run db:init  after setting up PostgreSQL.');
  }

  app.listen(env.port, () => {
    console.log(`\n🚀 Repository Intelligence API`);
    console.log(`   http://localhost:${env.port}`);
    console.log(`   Health: http://localhost:${env.port}/api/health\n`);
  });
}

start();
