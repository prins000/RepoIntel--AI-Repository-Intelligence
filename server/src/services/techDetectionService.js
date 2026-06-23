/**
 * Technology Detection Service
 * Automatically detects technologies, frameworks, and tools used in a repository.
 */
import { query } from '../config/database.js';

// Technology detection rules
const TECH_RULES = {
  // Frontend Frameworks
  'React': { packages: ['react', 'react-dom'], files: [], extensions: ['.jsx', '.tsx'] },
  'Next.js': { packages: ['next'], files: ['next.config.js', 'next.config.ts', 'next.config.mjs'] },
  'Vue.js': { packages: ['vue'], files: [], extensions: ['.vue'] },
  'Angular': { packages: ['@angular/core'], files: ['angular.json'] },
  'Svelte': { packages: ['svelte'], files: [], extensions: ['.svelte'] },
  'Astro': { packages: ['astro'], files: ['astro.config.mjs'] },

  // CSS / Styling
  'Tailwind CSS': { packages: ['tailwindcss'], files: ['tailwind.config.js', 'tailwind.config.ts'] },
  'Styled Components': { packages: ['styled-components'] },
  'Sass/SCSS': { packages: ['sass', 'node-sass'], extensions: ['.scss', '.sass'] },
  'CSS Modules': { patterns: ['.module.css', '.module.scss'] },

  // Backend Frameworks
  'Express.js': { packages: ['express'] },
  'Fastify': { packages: ['fastify'] },
  'NestJS': { packages: ['@nestjs/core'] },
  'Koa': { packages: ['koa'] },
  'Django': { packages: ['django'], files: ['manage.py', 'settings.py'] },
  'Flask': { packages: ['flask'] },
  'FastAPI': { packages: ['fastapi'] },
  'Spring Boot': { files: ['pom.xml', 'build.gradle'], patterns: ['spring-boot'] },
  'Gin': { goImports: ['github.com/gin-gonic/gin'] },
  'Fiber': { goImports: ['github.com/gofiber/fiber'] },

  // Databases
  'PostgreSQL': { packages: ['pg', 'postgres', 'psycopg2', 'asyncpg'], patterns: ['postgresql', 'postgres'] },
  'MongoDB': { packages: ['mongoose', 'mongodb', 'pymongo'] },
  'MySQL': { packages: ['mysql', 'mysql2', 'mysqlclient'] },
  'Redis': { packages: ['redis', 'ioredis', 'aioredis'] },
  'SQLite': { packages: ['sqlite3', 'better-sqlite3'] },
  'Supabase': { packages: ['@supabase/supabase-js'] },

  // ORM / Database Tools
  'Prisma': { packages: ['@prisma/client', 'prisma'], files: ['schema.prisma'] },
  'TypeORM': { packages: ['typeorm'] },
  'Sequelize': { packages: ['sequelize'] },
  'Drizzle ORM': { packages: ['drizzle-orm'] },
  'Knex.js': { packages: ['knex'] },
  'SQLAlchemy': { packages: ['sqlalchemy'] },

  // Authentication
  'NextAuth.js': { packages: ['next-auth', '@auth/core'] },
  'Passport.js': { packages: ['passport'] },
  'JWT': { packages: ['jsonwebtoken', 'jose'] },
  'Clerk': { packages: ['@clerk/nextjs', '@clerk/clerk-sdk-node'] },

  // Testing
  'Jest': { packages: ['jest'], files: ['jest.config.js', 'jest.config.ts'] },
  'Vitest': { packages: ['vitest'], files: ['vitest.config.ts'] },
  'Mocha': { packages: ['mocha'] },
  'Pytest': { packages: ['pytest'], files: ['pytest.ini', 'conftest.py'] },
  'Cypress': { packages: ['cypress'], files: ['cypress.config.js'] },
  'Playwright': { packages: ['@playwright/test'], files: ['playwright.config.ts'] },

  // Build Tools
  'Vite': { packages: ['vite'], files: ['vite.config.js', 'vite.config.ts'] },
  'Webpack': { packages: ['webpack'], files: ['webpack.config.js'] },
  'esbuild': { packages: ['esbuild'] },
  'Turbo': { packages: ['turbo'], files: ['turbo.json'] },

  // DevOps / Infrastructure
  'Docker': { files: ['Dockerfile', 'docker-compose.yml', 'docker-compose.yaml', '.dockerignore'] },
  'Kubernetes': { files: ['k8s/', 'kubernetes/'], patterns: ['apiVersion: apps/v1'] },
  'GitHub Actions': { files: ['.github/workflows/'] },
  'Vercel': { files: ['vercel.json', '.vercel/'] },
  'Netlify': { files: ['netlify.toml'] },

  // Language Runtimes
  'Node.js': { files: ['package.json'] },
  'TypeScript': { packages: ['typescript'], files: ['tsconfig.json'] },
  'Python': { files: ['requirements.txt', 'setup.py', 'pyproject.toml', 'Pipfile'] },
  'Go': { files: ['go.mod', 'go.sum'] },
  'Rust': { files: ['Cargo.toml'] },

  // API / Data
  'GraphQL': { packages: ['graphql', 'apollo-server', '@apollo/client'], extensions: ['.graphql', '.gql'] },
  'tRPC': { packages: ['@trpc/server', '@trpc/client'] },
  'Socket.IO': { packages: ['socket.io', 'socket.io-client'] },
  'Zod': { packages: ['zod'] },

  // State Management
  'Redux': { packages: ['redux', '@reduxjs/toolkit'] },
  'Zustand': { packages: ['zustand'] },
  'MobX': { packages: ['mobx'] },
  'Jotai': { packages: ['jotai'] },
  'Recoil': { packages: ['recoil'] },
};

/**
 * Detect technologies used in a repository.
 * @param {string} repositoryId
 * @returns {Promise<Object>} Categorized technology stack
 */
export async function detectTechnologies(repositoryId) {
  // Check cache
  const cached = await query('SELECT technologies FROM repositories WHERE id = $1', [repositoryId]);
  if (cached.rows[0]?.technologies) {
    return cached.rows[0].technologies;
  }

  // Get files and their paths
  const filesResult = await query(
    'SELECT path, language, content FROM files WHERE repository_id = $1',
    [repositoryId]
  );
  const files = filesResult.rows;
  const filePaths = files.map((f) => f.path);

  // Try to find package.json for npm packages
  const packageJsonFile = files.find((f) => f.path === 'package.json' || f.path.endsWith('/package.json'));
  let npmPackages = {};
  if (packageJsonFile?.content) {
    try {
      const pkg = JSON.parse(packageJsonFile.content);
      npmPackages = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
      };
    } catch (e) { /* ignore parse errors */ }
  }

  // Try to find requirements.txt for Python packages
  const reqFile = files.find((f) => f.path === 'requirements.txt' || f.path.endsWith('/requirements.txt'));
  let pythonPackages = [];
  if (reqFile?.content) {
    pythonPackages = reqFile.content.split('\n')
      .map((line) => line.trim().split(/[=<>!]/)[0].trim().toLowerCase())
      .filter(Boolean);
  }

  // Try to find go.mod for Go imports
  const goModFile = files.find((f) => f.path === 'go.mod');
  let goImports = [];
  if (goModFile?.content) {
    goImports = goModFile.content.match(/require\s+\([\s\S]*?\)/)?.[0]?.match(/[\w./\-]+/g) || [];
  }

  // Detect technologies
  const detected = [];
  const allPackages = { ...npmPackages };
  const allFilePathsStr = filePaths.join('\n').toLowerCase();

  for (const [tech, rules] of Object.entries(TECH_RULES)) {
    let match = false;
    const evidence = [];

    // Check npm packages
    if (rules.packages) {
      for (const pkg of rules.packages) {
        if (allPackages[pkg] || pythonPackages.includes(pkg.toLowerCase())) {
          match = true;
          evidence.push(`Package: ${pkg}`);
        }
      }
    }

    // Check files
    if (rules.files) {
      for (const file of rules.files) {
        if (filePaths.some((fp) => fp.toLowerCase().includes(file.toLowerCase()))) {
          match = true;
          evidence.push(`File: ${file}`);
        }
      }
    }

    // Check extensions
    if (rules.extensions) {
      for (const ext of rules.extensions) {
        if (filePaths.some((fp) => fp.endsWith(ext))) {
          match = true;
          evidence.push(`Extension: ${ext}`);
        }
      }
    }

    // Check patterns
    if (rules.patterns) {
      for (const pattern of rules.patterns) {
        if (allFilePathsStr.includes(pattern.toLowerCase())) {
          match = true;
          evidence.push(`Pattern: ${pattern}`);
        }
      }
    }

    // Check Go imports
    if (rules.goImports) {
      for (const imp of rules.goImports) {
        if (goImports.includes(imp)) {
          match = true;
          evidence.push(`Go import: ${imp}`);
        }
      }
    }

    if (match) {
      detected.push({ name: tech, evidence, category: categorizeTech(tech) });
    }
  }

  // Categorize results
  const categorized = {};
  for (const tech of detected) {
    if (!categorized[tech.category]) categorized[tech.category] = [];
    categorized[tech.category].push({ name: tech.name, evidence: tech.evidence });
  }

  const result = {
    stack: categorized,
    detected: detected.map((t) => t.name),
    totalDetected: detected.length,
    detectedAt: new Date().toISOString(),
  };

  // Cache
  await query('UPDATE repositories SET technologies = $1 WHERE id = $2', [JSON.stringify(result), repositoryId]);

  return result;
}

/**
 * Categorize a technology into a group.
 */
function categorizeTech(techName) {
  const categories = {
    'Frontend Framework': ['React', 'Next.js', 'Vue.js', 'Angular', 'Svelte', 'Astro'],
    'Styling': ['Tailwind CSS', 'Styled Components', 'Sass/SCSS', 'CSS Modules'],
    'Backend Framework': ['Express.js', 'Fastify', 'NestJS', 'Koa', 'Django', 'Flask', 'FastAPI', 'Spring Boot', 'Gin', 'Fiber'],
    'Database': ['PostgreSQL', 'MongoDB', 'MySQL', 'Redis', 'SQLite', 'Supabase'],
    'ORM / Database': ['Prisma', 'TypeORM', 'Sequelize', 'Drizzle ORM', 'Knex.js', 'SQLAlchemy'],
    'Authentication': ['NextAuth.js', 'Passport.js', 'JWT', 'Clerk'],
    'Testing': ['Jest', 'Vitest', 'Mocha', 'Pytest', 'Cypress', 'Playwright'],
    'Build Tools': ['Vite', 'Webpack', 'esbuild', 'Turbo'],
    'DevOps': ['Docker', 'Kubernetes', 'GitHub Actions', 'Vercel', 'Netlify'],
    'Language / Runtime': ['Node.js', 'TypeScript', 'Python', 'Go', 'Rust'],
    'API / Data': ['GraphQL', 'tRPC', 'Socket.IO', 'Zod'],
    'State Management': ['Redux', 'Zustand', 'MobX', 'Jotai', 'Recoil'],
  };

  for (const [category, techs] of Object.entries(categories)) {
    if (techs.includes(techName)) return category;
  }
  return 'Other';
}
