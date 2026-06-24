/**
 * AI Documentation Generator Service
 * Generates documentation artifacts using Gemini and repository context.
 */
import Groq from 'groq-sdk';
import env from '../config/env.js';
import { query } from '../config/database.js';
import { analyzeArchitecture } from './architectureService.js';
import { detectTechnologies } from './techDetectionService.js';

const groq = new Groq({ apiKey: env.groqApiKey });
const MODEL = 'llama-3.3-70b-versatile';

/**
 * Generate documentation for a repository.
 * @param {string} repositoryId
 * @param {string} docType - 'readme' | 'architecture' | 'onboarding' | 'api'
 * @returns {Promise<Object>} Generated documentation
 */
export async function generateDocumentation(repositoryId, docType = 'readme') {
  // Gather context
  const repoResult = await query('SELECT * FROM repositories WHERE id = $1', [repositoryId]);
  if (repoResult.rows.length === 0) throw new Error('Repository not found');
  const repo = repoResult.rows[0];

  const [architecture, technologies, filesSample] = await Promise.all([
    analyzeArchitecture(repositoryId).catch(() => null),
    detectTechnologies(repositoryId).catch(() => null),
    query('SELECT path, language, functions, classes FROM files WHERE repository_id = $1 ORDER BY size_bytes DESC LIMIT 30', [repositoryId]),
  ]);

  const context = {
    name: `${repo.owner}/${repo.name}`,
    description: repo.description,
    languages: repo.languages,
    architecture,
    technologies: technologies?.detected || [],
    keyFiles: filesSample.rows.map((f) => ({
      path: f.path,
      language: f.language,
      functions: (f.functions || []).map((fn) => fn.name),
      classes: (f.classes || []).map((c) => c.name),
    })),
  };

  const generators = {
    readme: generateReadme,
    architecture: generateArchitectureDoc,
    onboarding: generateOnboardingGuide,
    api: generateApiOverview,
  };

  const generator = generators[docType];
  if (!generator) throw new Error(`Unknown doc type: ${docType}`);

  return generator(context);
}

async function generateReadme(ctx) {
  const prompt = `Generate a professional README.md for the "${ctx.name}" repository.

Context:
- Description: ${ctx.description || 'N/A'}
- Languages: ${JSON.stringify(ctx.languages)}
- Technologies: ${ctx.technologies.join(', ')}
- Architecture: ${ctx.architecture?.summary?.substring(0, 500) || 'N/A'}
- Key files: ${ctx.keyFiles.map((f) => f.path).slice(0, 20).join(', ')}

Generate a complete README.md with:
1. Project title and badges
2. Overview/description
3. Key features (inferred from the codebase)
4. Tech stack
5. Getting started (setup instructions)
6. Project structure overview
7. Contributing guidelines
8. License section

Use proper markdown formatting with emojis for section headers.`;

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.4,
    max_tokens: 4096,
  });

  return { type: 'readme', title: 'README', content: response.choices[0]?.message?.content };
}

async function generateArchitectureDoc(ctx) {
  const prompt = `Generate detailed architecture documentation for the "${ctx.name}" repository.

Context:
- Technologies: ${ctx.technologies.join(', ')}
- Architecture summary: ${ctx.architecture?.summary || 'N/A'}
- Layers: ${JSON.stringify(ctx.architecture?.layers?.map((l) => ({ name: l.name, files: l.fileCount })) || [])}
- Patterns: ${JSON.stringify(ctx.architecture?.patterns || [])}
- Key files: ${ctx.keyFiles.map((f) => `${f.path} (${f.language})`).join('\n')}

Generate architecture documentation covering:
1. System overview
2. Architecture diagram description (describe what a diagram would show)
3. Component breakdown with responsibilities
4. Data flow
5. Design patterns used
6. Key design decisions

Format in markdown.`;

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 4096,
  });

  return { type: 'architecture', title: 'Architecture Documentation', content: response.choices[0]?.message?.content };
}

async function generateOnboardingGuide(ctx) {
  const prompt = `Generate a developer onboarding guide for the "${ctx.name}" repository.

Context:
- Technologies: ${ctx.technologies.join(', ')}
- Key files with functions: ${JSON.stringify(ctx.keyFiles.slice(0, 15))}
- Architecture: ${ctx.architecture?.summary?.substring(0, 300) || 'N/A'}

Generate a friendly, practical onboarding guide covering:
1. Prerequisites (what to install)
2. Initial setup steps
3. Understanding the codebase (where to start reading)
4. Key concepts to understand
5. Common development tasks
6. Debugging tips
7. Useful resources and links

Write for a developer who is new to this project. Be specific about file paths.`;

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.4,
    max_tokens: 4096,
  });

  return { type: 'onboarding', title: 'Onboarding Guide', content: response.choices[0]?.message?.content };
}

async function generateApiOverview(ctx) {
  // Find API-related files
  const apiFiles = ctx.keyFiles.filter((f) =>
    f.path.includes('route') || f.path.includes('api') || f.path.includes('controller') || f.path.includes('handler')
  );

  const prompt = `Generate an API overview document for the "${ctx.name}" repository.

API-related files:
${apiFiles.map((f) => `- ${f.path}: functions: ${f.functions.join(', ')}`).join('\n')}

All key files:
${ctx.keyFiles.map((f) => f.path).join('\n')}

Technologies: ${ctx.technologies.join(', ')}

Generate an API overview covering:
1. API architecture (REST, GraphQL, etc.)
2. Available endpoints/routes (inferred from file structure)
3. Authentication approach (if detectable)
4. Request/response patterns
5. Error handling approach

Format in markdown with tables for endpoints where possible.`;

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 4096,
  });

  return { type: 'api', title: 'API Overview', content: response.choices[0]?.message?.content };
}
