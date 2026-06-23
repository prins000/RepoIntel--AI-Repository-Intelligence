/**
 * Multi-language code parser.
 * Uses @babel/parser for JS/TS and regex patterns for other languages.
 */

/**
 * Parse a source file and extract structural information.
 * @param {string} content - File content
 * @param {string} language - Detected language
 * @param {string} filePath - File path for context
 * @returns {Object} Parsed file information
 */
export function parseFile(content, language, filePath) {
  const lines = content.split('\n');

  const result = {
    path: filePath,
    language,
    imports: [],
    exports: [],
    classes: [],
    functions: [],
    dependencies: [],
    lineCount: lines.length,
  };

  try {
    switch (language) {
      case 'javascript':
      case 'typescript':
        parseJavaScriptLike(content, result);
        break;
      case 'python':
        parsePython(content, result);
        break;
      case 'java':
      case 'kotlin':
        parseJavaLike(content, result);
        break;
      case 'go':
        parseGo(content, result);
        break;
      case 'rust':
        parseRust(content, result);
        break;
      case 'ruby':
        parseRuby(content, result);
        break;
      case 'php':
        parsePHP(content, result);
        break;
      case 'csharp':
        parseCSharp(content, result);
        break;
      default:
        parseGeneric(content, result);
    }
  } catch (err) {
    // Fall back to generic parsing on error
    parseGeneric(content, result);
  }

  // Extract dependency modules from imports
  result.dependencies = [...new Set(result.imports.map((i) => i.source).filter(Boolean))];

  return result;
}

// ──────────────────────────────────────────────────────
// JavaScript / TypeScript Parser
// ──────────────────────────────────────────────────────

function parseJavaScriptLike(content, result) {
  const lines = content.split('\n');

  // Parse imports
  const importRegex = /import\s+(?:(?:\{[^}]*\}|[\w*]+(?:\s+as\s+\w+)?)\s+from\s+)?['"]([^'"]+)['"]/g;
  const requireRegex = /(?:const|let|var)\s+(?:\{[^}]*\}|\w+)\s*=\s*require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

  let match;
  while ((match = importRegex.exec(content))) {
    result.imports.push({
      statement: match[0].trim(),
      source: match[1],
      line: getLineNumber(content, match.index),
    });
  }
  while ((match = requireRegex.exec(content))) {
    result.imports.push({
      statement: match[0].trim(),
      source: match[1],
      line: getLineNumber(content, match.index),
    });
  }

  // Parse exports
  const exportRegex = /export\s+(?:default\s+)?(?:class|function|const|let|var|async\s+function)\s+(\w+)/g;
  while ((match = exportRegex.exec(content))) {
    result.exports.push({
      name: match[1],
      isDefault: match[0].includes('default'),
      line: getLineNumber(content, match.index),
    });
  }

  // Parse functions
  const funcPatterns = [
    // Regular function declarations
    /(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/g,
    // Arrow functions assigned to const/let/var
    /(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(?([^)=]*)\)?\s*=>/g,
    // Class method syntax (outside of class, e.g. object methods)
    /(\w+)\s*\(([^)]*)\)\s*\{/g,
  ];

  const seenFunctions = new Set();
  for (const pattern of funcPatterns.slice(0, 2)) {
    while ((match = pattern.exec(content))) {
      const name = match[1];
      if (seenFunctions.has(name)) continue;
      seenFunctions.add(name);

      const startLine = getLineNumber(content, match.index);
      const endLine = findBlockEnd(lines, startLine - 1);

      result.functions.push({
        name,
        params: match[2] ? match[2].split(',').map((p) => p.trim()).filter(Boolean) : [],
        startLine,
        endLine,
        body: lines.slice(startLine - 1, endLine).join('\n'),
      });
    }
  }

  // Parse classes
  const classRegex = /(?:export\s+)?(?:default\s+)?class\s+(\w+)(?:\s+extends\s+(\w+))?\s*\{/g;
  while ((match = classRegex.exec(content))) {
    const name = match[1];
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);

    // Find methods within the class
    const classBody = lines.slice(startLine - 1, endLine).join('\n');
    const methods = [];
    const methodRegex = /(?:async\s+)?(\w+)\s*\(([^)]*)\)\s*\{/g;
    let methodMatch;
    while ((methodMatch = methodRegex.exec(classBody))) {
      if (methodMatch[1] !== 'if' && methodMatch[1] !== 'for' && methodMatch[1] !== 'while') {
        methods.push({
          name: methodMatch[1],
          params: methodMatch[2] ? methodMatch[2].split(',').map((p) => p.trim()).filter(Boolean) : [],
        });
      }
    }

    result.classes.push({
      name,
      extends: match[2] || null,
      startLine,
      endLine,
      methods,
    });
  }
}

// ──────────────────────────────────────────────────────
// Python Parser
// ──────────────────────────────────────────────────────

function parsePython(content, result) {
  const lines = content.split('\n');

  // Imports
  const importRegex = /^(?:from\s+([\w.]+)\s+)?import\s+(.+)/gm;
  let match;
  while ((match = importRegex.exec(content))) {
    result.imports.push({
      statement: match[0].trim(),
      source: match[1] || match[2].split(',')[0].trim().split(' ')[0],
      line: getLineNumber(content, match.index),
    });
  }

  // Functions (def)
  const funcRegex = /^(\s*)(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)/gm;
  while ((match = funcRegex.exec(content))) {
    const indent = match[1].length;
    const startLine = getLineNumber(content, match.index);
    const endLine = findPythonBlockEnd(lines, startLine - 1, indent);

    result.functions.push({
      name: match[2],
      params: match[3] ? match[3].split(',').map((p) => p.trim()).filter(Boolean) : [],
      startLine,
      endLine,
      body: lines.slice(startLine - 1, endLine).join('\n'),
    });
  }

  // Classes
  const classRegex = /^class\s+(\w+)(?:\(([^)]*)\))?\s*:/gm;
  while ((match = classRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findPythonBlockEnd(lines, startLine - 1, 0);

    result.classes.push({
      name: match[1],
      extends: match[2] || null,
      startLine,
      endLine,
      methods: [],
    });
  }
}

// ──────────────────────────────────────────────────────
// Java-like Parser (Java, Kotlin)
// ──────────────────────────────────────────────────────

function parseJavaLike(content, result) {
  const lines = content.split('\n');

  // Imports
  const importRegex = /^import\s+(?:static\s+)?([\w.]+);/gm;
  let match;
  while ((match = importRegex.exec(content))) {
    result.imports.push({
      statement: match[0].trim(),
      source: match[1],
      line: getLineNumber(content, match.index),
    });
  }

  // Classes
  const classRegex = /(?:public|private|protected)?\s*(?:abstract|final)?\s*class\s+(\w+)(?:\s+extends\s+(\w+))?(?:\s+implements\s+([\w,\s]+))?\s*\{/g;
  while ((match = classRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.classes.push({
      name: match[1],
      extends: match[2] || null,
      startLine,
      endLine,
      methods: [],
    });
  }

  // Methods
  const methodRegex = /(?:public|private|protected)?\s*(?:static)?\s*(?:[\w<>\[\]]+)\s+(\w+)\s*\(([^)]*)\)\s*(?:throws\s+[\w,\s]+)?\s*\{/g;
  while ((match = methodRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.functions.push({
      name: match[1],
      params: match[2] ? match[2].split(',').map((p) => p.trim()).filter(Boolean) : [],
      startLine,
      endLine,
      body: lines.slice(startLine - 1, endLine).join('\n'),
    });
  }
}

// ──────────────────────────────────────────────────────
// Go Parser
// ──────────────────────────────────────────────────────

function parseGo(content, result) {
  const lines = content.split('\n');

  // Imports
  const importRegex = /import\s+(?:"([^"]+)"|\(([\s\S]*?)\))/g;
  let match;
  while ((match = importRegex.exec(content))) {
    if (match[1]) {
      result.imports.push({ statement: match[0].trim(), source: match[1], line: getLineNumber(content, match.index) });
    } else if (match[2]) {
      const imports = match[2].match(/"([^"]+)"/g) || [];
      imports.forEach((imp) => {
        result.imports.push({ statement: imp, source: imp.replace(/"/g, ''), line: getLineNumber(content, match.index) });
      });
    }
  }

  // Functions
  const funcRegex = /func\s+(?:\((\w+)\s+\*?(\w+)\)\s+)?(\w+)\s*\(([^)]*)\)/g;
  while ((match = funcRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.functions.push({
      name: match[3],
      params: match[4] ? match[4].split(',').map((p) => p.trim()).filter(Boolean) : [],
      startLine,
      endLine,
      receiver: match[2] || null,
      body: lines.slice(startLine - 1, endLine).join('\n'),
    });
  }

  // Structs (as classes)
  const structRegex = /type\s+(\w+)\s+struct\s*\{/g;
  while ((match = structRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.classes.push({ name: match[1], startLine, endLine, methods: [] });
  }
}

// ──────────────────────────────────────────────────────
// Rust Parser
// ──────────────────────────────────────────────────────

function parseRust(content, result) {
  const lines = content.split('\n');

  const useRegex = /^use\s+([\w:]+)/gm;
  let match;
  while ((match = useRegex.exec(content))) {
    result.imports.push({ statement: match[0].trim(), source: match[1], line: getLineNumber(content, match.index) });
  }

  const fnRegex = /(?:pub\s+)?(?:async\s+)?fn\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)/g;
  while ((match = fnRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.functions.push({
      name: match[1],
      params: match[2] ? match[2].split(',').map((p) => p.trim()).filter(Boolean) : [],
      startLine, endLine,
      body: lines.slice(startLine - 1, endLine).join('\n'),
    });
  }

  const structRegex = /(?:pub\s+)?struct\s+(\w+)/g;
  while ((match = structRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.classes.push({ name: match[1], startLine, endLine, methods: [] });
  }
}

// ──────────────────────────────────────────────────────
// Ruby Parser
// ──────────────────────────────────────────────────────

function parseRuby(content, result) {
  const lines = content.split('\n');

  const requireRegex = /require(?:_relative)?\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = requireRegex.exec(content))) {
    result.imports.push({ statement: match[0].trim(), source: match[1], line: getLineNumber(content, match.index) });
  }

  const defRegex = /^\s*def\s+(?:self\.)?(\w+)(?:\(([^)]*)\))?/gm;
  while ((match = defRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    result.functions.push({ name: match[1], params: match[2] ? match[2].split(',').map((p) => p.trim()) : [], startLine, endLine: startLine + 5 });
  }

  const classRegex = /^class\s+(\w+)(?:\s*<\s*(\w+))?/gm;
  while ((match = classRegex.exec(content))) {
    result.classes.push({ name: match[1], extends: match[2] || null, startLine: getLineNumber(content, match.index), endLine: getLineNumber(content, match.index) + 10, methods: [] });
  }
}

// ──────────────────────────────────────────────────────
// PHP Parser
// ──────────────────────────────────────────────────────

function parsePHP(content, result) {
  const lines = content.split('\n');

  const useRegex = /^use\s+([\w\\]+)/gm;
  let match;
  while ((match = useRegex.exec(content))) {
    result.imports.push({ statement: match[0].trim(), source: match[1], line: getLineNumber(content, match.index) });
  }

  const funcRegex = /(?:public|private|protected|static|\s)*function\s+(\w+)\s*\(([^)]*)\)/g;
  while ((match = funcRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.functions.push({ name: match[1], params: match[2] ? match[2].split(',').map((p) => p.trim()) : [], startLine, endLine, body: lines.slice(startLine - 1, endLine).join('\n') });
  }

  const classRegex = /class\s+(\w+)(?:\s+extends\s+(\w+))?\s*\{/g;
  while ((match = classRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.classes.push({ name: match[1], extends: match[2] || null, startLine, endLine, methods: [] });
  }
}

// ──────────────────────────────────────────────────────
// C# Parser
// ──────────────────────────────────────────────────────

function parseCSharp(content, result) {
  const lines = content.split('\n');

  const usingRegex = /^using\s+([\w.]+);/gm;
  let match;
  while ((match = usingRegex.exec(content))) {
    result.imports.push({ statement: match[0].trim(), source: match[1], line: getLineNumber(content, match.index) });
  }

  const classRegex = /(?:public|private|internal|protected)?\s*(?:static|abstract|sealed)?\s*class\s+(\w+)(?:\s*:\s*([\w,\s]+))?\s*\{/g;
  while ((match = classRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.classes.push({ name: match[1], extends: match[2] || null, startLine, endLine, methods: [] });
  }

  const methodRegex = /(?:public|private|protected|internal)?\s*(?:static|async|virtual|override)?\s*(?:[\w<>\[\]?]+)\s+(\w+)\s*\(([^)]*)\)\s*\{/g;
  while ((match = methodRegex.exec(content))) {
    const startLine = getLineNumber(content, match.index);
    const endLine = findBlockEnd(lines, startLine - 1);
    result.functions.push({ name: match[1], params: match[2] ? match[2].split(',').map((p) => p.trim()) : [], startLine, endLine, body: lines.slice(startLine - 1, endLine).join('\n') });
  }
}

// ──────────────────────────────────────────────────────
// Generic/Fallback Parser
// ──────────────────────────────────────────────────────

function parseGeneric(content, result) {
  // Try common function patterns
  const funcRegex = /(?:function|func|def|fn|sub)\s+(\w+)\s*\(/g;
  let match;
  while ((match = funcRegex.exec(content))) {
    result.functions.push({
      name: match[1],
      params: [],
      startLine: getLineNumber(content, match.index),
      endLine: getLineNumber(content, match.index) + 5,
    });
  }
}

// ──────────────────────────────────────────────────────
// Helper Utilities
// ──────────────────────────────────────────────────────

/**
 * Get 1-based line number for a character position.
 */
function getLineNumber(content, charIndex) {
  return content.substring(0, charIndex).split('\n').length;
}

/**
 * Find the end of a brace-delimited block starting at a given line.
 */
function findBlockEnd(lines, startIndex) {
  let braceCount = 0;
  let foundOpen = false;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    for (const char of line) {
      if (char === '{') {
        braceCount++;
        foundOpen = true;
      } else if (char === '}') {
        braceCount--;
        if (foundOpen && braceCount === 0) {
          return i + 1; // 1-indexed
        }
      }
    }
  }

  // Fallback: return start + reasonable range
  return Math.min(startIndex + 30, lines.length);
}

/**
 * Find the end of a Python indentation block.
 */
function findPythonBlockEnd(lines, startIndex, baseIndent) {
  for (let i = startIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue; // skip blank lines

    const indent = line.length - line.trimStart().length;
    if (indent <= baseIndent && line.trim() !== '') {
      return i; // 1-indexed (line before is the end)
    }
  }
  return lines.length;
}
