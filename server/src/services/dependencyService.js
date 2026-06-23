/**
 * Dependency Graph Service
 * Builds and queries dependency relationships between files.
 */
import { query } from '../config/database.js';

/**
 * Build the full dependency graph for a repository.
 * @param {string} repositoryId
 * @returns {Promise<Object>} Dependency graph with nodes and edges
 */
export async function buildDependencyGraph(repositoryId) {
  const filesResult = await query(
    'SELECT id, path, language, imports, exports, dependencies, functions, classes, size_bytes FROM files WHERE repository_id = $1',
    [repositoryId]
  );
  const files = filesResult.rows;

  // Build a path index for resolving imports
  const pathIndex = {};
  for (const file of files) {
    pathIndex[file.path] = file;

    // Also index by basename and various shortened forms
    const parts = file.path.split('/');
    const basename = parts[parts.length - 1];
    const noExt = basename.replace(/\.[^.]+$/, '');
    if (!pathIndex[basename]) pathIndex[basename] = file;
    if (!pathIndex[noExt]) pathIndex[noExt] = file;
  }

  // Build edges (dependency relationships)
  const edges = [];
  const adjacency = {};       // file → files it depends on
  const reverseAdj = {};      // file → files that depend on it

  for (const file of files) {
    const deps = file.dependencies || [];
    adjacency[file.path] = [];

    for (const dep of deps) {
      // Try to resolve the dependency to an actual file
      const resolved = resolveImport(dep, file.path, pathIndex);
      if (resolved) {
        edges.push({
          source: file.path,
          target: resolved.path,
          type: 'imports',
        });
        adjacency[file.path].push(resolved.path);

        if (!reverseAdj[resolved.path]) reverseAdj[resolved.path] = [];
        reverseAdj[resolved.path].push(file.path);
      }
    }
  }

  // Build nodes with metrics
  const nodes = files.map((file) => {
    const functions = file.functions || [];
    const classes = file.classes || [];
    const importCount = reverseAdj[file.path]?.length || 0;

    return {
      id: file.path,
      label: file.path.split('/').pop(),
      fullPath: file.path,
      language: file.language,
      size: file.size_bytes || 0,
      functionCount: functions.length,
      classCount: classes.length,
      importedBy: importCount,
      dependsOn: adjacency[file.path]?.length || 0,
      // Criticality score: higher = more important
      criticality: importCount * 3 + (functions.length || 0) + (classes.length || 0),
    };
  });

  // Detect circular dependencies
  const circles = detectCircularDependencies(adjacency);

  return {
    nodes: nodes.sort((a, b) => b.criticality - a.criticality),
    edges,
    circles,
    stats: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      circularDeps: circles.length,
      mostCritical: nodes.slice(0, 5).map((n) => ({ path: n.fullPath, score: n.criticality })),
    },
  };
}

/**
 * Get impact analysis: what breaks if a file changes?
 * @param {string} repositoryId
 * @param {string} filePath - Path of the file to analyze
 * @returns {Promise<Object>} Impact analysis report
 */
export async function getFileImpact(repositoryId, filePath) {
  const graph = await buildDependencyGraph(repositoryId);

  // Build reverse adjacency map from edges
  const reverseAdj = {};
  for (const edge of graph.edges) {
    if (!reverseAdj[edge.target]) reverseAdj[edge.target] = [];
    reverseAdj[edge.target].push(edge.source);
  }

  // BFS to find all transitive dependents
  const directDependents = reverseAdj[filePath] || [];
  const allDependents = new Set();
  const queue = [...directDependents];

  while (queue.length > 0) {
    const current = queue.shift();
    if (allDependents.has(current)) continue;
    allDependents.add(current);

    const deps = reverseAdj[current] || [];
    queue.push(...deps);
  }

  return {
    file: filePath,
    directDependents,
    transitiveDependents: [...allDependents],
    totalImpact: allDependents.size,
    riskLevel: allDependents.size > 10 ? 'high' : allDependents.size > 3 ? 'medium' : 'low',
  };
}

/**
 * Resolve an import string to an actual file in the repository.
 */
function resolveImport(importSource, currentFilePath, pathIndex) {
  if (!importSource) return null;

  // Skip external packages (no relative path indicator and no match)
  if (!importSource.startsWith('.') && !importSource.startsWith('/')) {
    // Check if it matches any file path directly
    if (pathIndex[importSource]) return pathIndex[importSource];
    return null;
  }

  // Resolve relative imports
  const currentDir = currentFilePath.split('/').slice(0, -1).join('/');
  let resolved = normalizePath(currentDir + '/' + importSource);

  // Try with extensions
  const extensions = ['.js', '.ts', '.jsx', '.tsx', '.py', '.go', '.rs', '/index.js', '/index.ts'];

  if (pathIndex[resolved]) return pathIndex[resolved];

  for (const ext of extensions) {
    if (pathIndex[resolved + ext]) return pathIndex[resolved + ext];
  }

  return null;
}

/**
 * Normalize a file path (resolve ../ and ./)
 */
function normalizePath(path) {
  const parts = path.split('/');
  const normalized = [];

  for (const part of parts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      normalized.pop();
    } else {
      normalized.push(part);
    }
  }

  return normalized.join('/');
}

/**
 * Detect circular dependencies using DFS.
 */
function detectCircularDependencies(adjacency) {
  const circles = [];
  const visited = new Set();
  const stack = new Set();

  function dfs(node, path) {
    if (stack.has(node)) {
      const cycleStart = path.indexOf(node);
      const cycle = path.slice(cycleStart);
      cycle.push(node);
      circles.push(cycle);
      return;
    }

    if (visited.has(node)) return;

    visited.add(node);
    stack.add(node);

    const neighbors = adjacency[node] || [];
    for (const neighbor of neighbors) {
      dfs(neighbor, [...path, node]);
    }

    stack.delete(node);
  }

  for (const node of Object.keys(adjacency)) {
    dfs(node, []);
  }

  return circles;
}
