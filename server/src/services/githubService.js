import env from '../config/env.js';

const GITHUB_API = 'https://api.github.com';
const headers = {
  Authorization: `Bearer ${env.githubToken}`,
  Accept: 'application/vnd.github.v3+json',
  'X-GitHub-Api-Version': '2022-11-28',
};

// File extensions to skip during ingestion
const SKIP_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.bmp',
  '.mp4', '.mp3', '.wav', '.ogg', '.webm',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.zip', '.tar', '.gz', '.rar', '.7z',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.exe', '.dll', '.so', '.dylib',
  '.min.js', '.min.css',
  '.lock', '.map',
]);

// Directories to skip
const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '__pycache__',
  'vendor', 'venv', '.venv', 'env', '.env', 'coverage',
  '.idea', '.vscode', 'target', 'bin', 'obj',
  '.gradle', '.maven', 'bower_components',
]);

// Language detection by extension
const LANGUAGE_MAP = {
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.ts': 'typescript', '.tsx': 'typescript',
  '.py': 'python', '.pyw': 'python',
  '.java': 'java',
  '.go': 'go',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.php': 'php',
  '.cs': 'csharp',
  '.cpp': 'cpp', '.cc': 'cpp', '.cxx': 'cpp', '.c': 'c', '.h': 'c',
  '.swift': 'swift',
  '.kt': 'kotlin', '.kts': 'kotlin',
  '.scala': 'scala',
  '.r': 'r', '.R': 'r',
  '.sql': 'sql',
  '.sh': 'shell', '.bash': 'shell', '.zsh': 'shell',
  '.yaml': 'yaml', '.yml': 'yaml',
  '.json': 'json',
  '.xml': 'xml',
  '.html': 'html', '.htm': 'html',
  '.css': 'css', '.scss': 'scss', '.less': 'less',
  '.md': 'markdown', '.mdx': 'markdown',
  '.dockerfile': 'docker',
  '.toml': 'toml',
  '.ini': 'ini',
  '.cfg': 'config',
  '.env': 'env',
  '.prisma': 'prisma',
  '.graphql': 'graphql', '.gql': 'graphql',
  '.proto': 'protobuf',
  '.vue': 'vue',
  '.svelte': 'svelte',
  '.dart': 'dart',
  '.lua': 'lua',
  '.ex': 'elixir', '.exs': 'elixir',
  '.erl': 'erlang',
  '.hs': 'haskell',
  '.clj': 'clojure',
};

/**
 * Parse a GitHub URL into owner and repo name.
 */
export function parseGitHubUrl(url) {
  const patterns = [
    /github\.com\/([^/]+)\/([^/?.#]+)/,
    /^([^/]+)\/([^/]+)$/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return {
        owner: match[1],
        repo: match[2].replace(/\.git$/, ''),
      };
    }
  }

  return null;
}

/**
 * Fetch with retry and rate-limit handling.
 */
async function githubFetch(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const response = await fetch(url, { headers });

    if (response.ok) {
      return response.json();
    }

    // Rate limit hit
    if (response.status === 403) {
      const resetTime = response.headers.get('X-RateLimit-Reset');
      if (resetTime) {
        const waitMs = Math.max(0, (parseInt(resetTime) * 1000) - Date.now()) + 1000;
        console.warn(`⏳ Rate limited. Waiting ${Math.ceil(waitMs / 1000)}s...`);
        await sleep(Math.min(waitMs, 60000));
        continue;
      }
    }

    // Retry on server errors
    if (response.status >= 500 && attempt < retries) {
      await sleep(attempt * 2000);
      continue;
    }

    throw new Error(`GitHub API error: ${response.status} ${response.statusText} for ${url}`);
  }
}

/**
 * Fetch repository metadata.
 */
export async function fetchRepoMetadata(owner, repo) {
  const data = await githubFetch(`${GITHUB_API}/repos/${owner}/${repo}`);
  return {
    name: data.name,
    owner: data.owner.login,
    description: data.description,
    defaultBranch: data.default_branch,
    stars: data.stargazers_count,
    forks: data.forks_count,
    language: data.language,
    htmlUrl: data.html_url,
    topics: data.topics || [],
    size: data.size, // KB
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

/**
 * Fetch repository language breakdown.
 */
export async function fetchLanguages(owner, repo) {
  return githubFetch(`${GITHUB_API}/repos/${owner}/${repo}/languages`);
}

/**
 * Fetch the full repository file tree recursively.
 * Returns only source code files (filters out binaries, node_modules, etc.)
 */
export async function fetchRepoTree(owner, repo, branch = 'main') {
  const data = await githubFetch(
    `${GITHUB_API}/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`
  );

  if (!data.tree) {
    throw new Error('Failed to fetch repository tree');
  }

  // Filter to relevant source files only
  return data.tree
    .filter((item) => {
      if (item.type !== 'blob') return false;

      // Check directory exclusions
      const pathParts = item.path.split('/');
      if (pathParts.some((part) => SKIP_DIRS.has(part))) return false;

      // Check file extension exclusions
      const ext = getExtension(item.path);
      if (SKIP_EXTENSIONS.has(ext)) return false;

      // Skip files that are too large (> 500KB)
      if (item.size && item.size > 500000) return false;

      return true;
    })
    .map((item) => ({
      path: item.path,
      sha: item.sha,
      size: item.size || 0,
      language: detectLanguage(item.path),
    }));
}

/**
 * Fetch the content of a single file.
 */
export async function fetchFileContent(owner, repo, path) {
  try {
    const data = await githubFetch(
      `${GITHUB_API}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`
    );

    if (data.encoding === 'base64' && data.content) {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }

    return data.content || '';
  } catch (err) {
    console.warn(`⚠️  Could not fetch ${path}: ${err.message}`);
    return null;
  }
}

/**
 * Batch-fetch file contents with concurrency control.
 */
export async function batchFetchFiles(owner, repo, files, concurrency = 5, onProgress) {
  const results = [];
  let completed = 0;

  for (let i = 0; i < files.length; i += concurrency) {
    const batch = files.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(async (file) => {
        const content = await fetchFileContent(owner, repo, file.path);
        completed++;
        if (onProgress) onProgress(completed, files.length);
        return { ...file, content };
      })
    );
    results.push(...batchResults);

    // Small delay between batches to avoid rate limiting
    if (i + concurrency < files.length) {
      await sleep(200);
    }
  }

  return results.filter((f) => f.content !== null);
}

/**
 * Get file extension including compound extensions.
 */
function getExtension(filePath) {
  const basename = filePath.split('/').pop();
  // Check compound extensions first
  if (basename.endsWith('.min.js')) return '.min.js';
  if (basename.endsWith('.min.css')) return '.min.css';

  const dotIndex = basename.lastIndexOf('.');
  if (dotIndex === -1) return '';
  return basename.substring(dotIndex).toLowerCase();
}

/**
 * Detect programming language from file path.
 */
export function detectLanguage(filePath) {
  const basename = filePath.split('/').pop().toLowerCase();

  // Special filenames
  if (basename === 'dockerfile' || basename.startsWith('dockerfile.')) return 'docker';
  if (basename === 'makefile') return 'makefile';
  if (basename === '.gitignore') return 'gitignore';
  if (basename === 'cmakelists.txt') return 'cmake';

  const ext = getExtension(filePath);
  return LANGUAGE_MAP[ext] || 'text';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
