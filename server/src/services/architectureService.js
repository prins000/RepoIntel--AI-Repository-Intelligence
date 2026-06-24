/**
 * Architecture Analysis Service
 * Detects architectural patterns and layers from repository structure.
 */
import Groq from 'groq-sdk';
import env from '../config/env.js';
import { query } from '../config/database.js';

const groq = new Groq({ apiKey: env.groqApiKey });

// Pattern matchers for architectural layers
const LAYER_PATTERNS = {
  frontend: {
    paths: ['src/components', 'src/pages', 'src/views', 'src/app', 'components/', 'pages/', 'views/', 'public/', 'static/', 'assets/'],
    extensions: ['.jsx', '.tsx', '.vue', '.svelte'],
    files: ['App.jsx', 'App.tsx', 'App.vue', 'index.html'],
  },
  backend: {
    paths: ['src/routes', 'src/controllers', 'src/api', 'routes/', 'controllers/', 'api/', 'handlers/', 'server/', 'src/server'],
    extensions: [],
    files: ['server.js', 'server.ts', 'app.js', 'app.ts', 'main.go', 'main.py'],
  },
  database: {
    paths: ['src/models', 'models/', 'prisma/', 'migrations/', 'src/db', 'database/', 'schema/', 'entities/'],
    extensions: ['.prisma', '.sql'],
    files: ['schema.prisma', 'knexfile.js', 'ormconfig.ts'],
  },
  authentication: {
    paths: ['src/auth', 'auth/', 'src/middleware/auth'],
    keywords: ['auth', 'login', 'jwt', 'session', 'passport', 'oauth', 'token'],
  },
  testing: {
    paths: ['tests/', 'test/', '__tests__/', 'spec/', 'src/tests'],
    extensions: ['.test.js', '.test.ts', '.spec.js', '.spec.ts', '.test.py'],
    files: ['jest.config.js', 'vitest.config.ts', 'pytest.ini'],
  },
  configuration: {
    paths: ['config/', 'src/config'],
    files: ['docker-compose.yml', 'Dockerfile', '.env.example', 'webpack.config.js', 'vite.config.js', 'tsconfig.json', 'next.config.js'],
  },
  middleware: {
    paths: ['src/middleware', 'middleware/', 'src/middlewares'],
    keywords: ['middleware', 'interceptor', 'guard'],
  },
  services: {
    paths: ['src/services', 'services/', 'src/lib', 'lib/', 'utils/', 'src/utils', 'helpers/'],
    keywords: ['service', 'helper', 'util'],
  },
};

/**
 * Analyze repository architecture.
 * @param {string} repositoryId
 * @returns {Promise<Object>} Architecture report
 */
export async function analyzeArchitecture(repositoryId) {
  // Check cache
  const cached = await query('SELECT architecture FROM repositories WHERE id = $1', [repositoryId]);
  if (cached.rows[0]?.architecture) {
    return cached.rows[0].architecture;
  }

  // Get all file paths
  const filesResult = await query(
    'SELECT path, language, size_bytes, functions, classes, imports FROM files WHERE repository_id = $1',
    [repositoryId]
  );
  const files = filesResult.rows;

  // Detect layers
  const layers = detectLayers(files);

  // Detect patterns
  const patterns = detectPatterns(files);

  // Generate AI summary
  const summary = await generateArchitectureSummary(repositoryId, files, layers, patterns);

  const architecture = {
    layers,
    patterns,
    summary,
    fileTree: buildSimpleTree(files.map((f) => f.path)),
    generatedAt: new Date().toISOString(),
  };

  // Cache result
  await query('UPDATE repositories SET architecture = $1 WHERE id = $2', [JSON.stringify(architecture), repositoryId]);

  return architecture;
}

/**
 * Detect architectural layers from file paths.
 */
function detectLayers(files) {
  const layers = [];

  for (const [layerName, patterns] of Object.entries(LAYER_PATTERNS)) {
    const matchingFiles = files.filter((file) => {
      const path = file.path.toLowerCase();

      // Check path patterns
      if (patterns.paths?.some((p) => path.includes(p.toLowerCase()))) return true;

      // Check file extensions
      if (patterns.extensions?.some((ext) => path.endsWith(ext))) return true;

      // Check specific filenames
      const filename = path.split('/').pop();
      if (patterns.files?.some((f) => filename === f.toLowerCase())) return true;

      // Check keywords
      if (patterns.keywords?.some((kw) => path.includes(kw.toLowerCase()))) return true;

      return false;
    });

    if (matchingFiles.length > 0) {
      layers.push({
        name: layerName.charAt(0).toUpperCase() + layerName.slice(1),
        type: layerName,
        fileCount: matchingFiles.length,
        files: matchingFiles.map((f) => f.path).slice(0, 20),
        languages: [...new Set(matchingFiles.map((f) => f.language).filter(Boolean))],
      });
    }
  }

  return layers.sort((a, b) => b.fileCount - a.fileCount);
}

/**
 * Detect architectural patterns.
 */
function detectPatterns(files) {
  const patterns = [];
  const allPaths = files.map((f) => f.path.toLowerCase());
  const allPathsStr = allPaths.join('\n');

  // MVC
  if ((allPathsStr.includes('model') || allPathsStr.includes('schema')) &&
      (allPathsStr.includes('view') || allPathsStr.includes('component') || allPathsStr.includes('page')) &&
      (allPathsStr.includes('controller') || allPathsStr.includes('route'))) {
    patterns.push('MVC (Model-View-Controller)');
  }

  // REST API
  if (allPathsStr.includes('route') || allPathsStr.includes('api/')) {
    patterns.push('REST API');
  }

  // Component-based
  if (allPathsStr.includes('component')) {
    patterns.push('Component-based Architecture');
  }

  // Microservices indicators
  if (allPaths.filter((p) => p.includes('service')).length > 3) {
    patterns.push('Service-oriented Architecture');
  }

  // Monorepo
  if (allPathsStr.includes('packages/') || allPathsStr.includes('apps/')) {
    patterns.push('Monorepo');
  }

  // Event-driven
  if (allPathsStr.includes('event') || allPathsStr.includes('listener') || allPathsStr.includes('handler')) {
    patterns.push('Event-driven');
  }

  return patterns;
}

/**
 * Generate AI-powered architecture summary.
 */
async function generateArchitectureSummary(repositoryId, files, layers, patterns) {
  const repoResult = await query('SELECT name, owner, description, languages FROM repositories WHERE id = $1', [repositoryId]);
  const repo = repoResult.rows[0];

  const fileTree = files.map((f) => f.path).sort().join('\n');

  const prompt = `Analyze the architecture of the "${repo.owner}/${repo.name}" repository.
${repo.description ? `Description: ${repo.description}` : ''}

Detected layers: ${layers.map((l) => `${l.name} (${l.fileCount} files)`).join(', ')}
Detected patterns: ${patterns.join(', ')}
Languages: ${Object.keys(repo.languages || {}).join(', ')}

File structure (showing up to 100 files):
${fileTree.split('\n').slice(0, 100).join('\n')}

Provide a concise (3-5 paragraph) architecture summary covering:
1. Overall architecture style and organization
2. Key components and their responsibilities
3. How data flows through the system
4. Notable design decisions or patterns`;

  try {
    const response = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 2048,
    });
    return response.choices[0]?.message?.content || 'Architecture summary could not be generated.';
  } catch (err) {
    console.warn('⚠️  AI summary generation failed:', err.message);
    return 'Architecture summary is not available. See detected layers and patterns above.';
  }
}

/**
 * Build a simple tree structure from file paths.
 */
function buildSimpleTree(paths) {
  const tree = {};
  for (const path of paths) {
    const parts = path.split('/');
    let current = tree;
    for (const part of parts) {
      if (!current[part]) current[part] = {};
      current = current[part];
    }
  }
  return tree;
}
