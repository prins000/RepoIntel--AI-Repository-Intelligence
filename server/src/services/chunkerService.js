/**
 * Chunking Pipeline
 * Splits parsed files into semantically meaningful chunks for embedding.
 */

const MAX_CHUNK_SIZE = 3000;  // Max characters per chunk
const MIN_CHUNK_SIZE = 50;    // Min characters to create a chunk

/**
 * Chunk a parsed file into semantic segments.
 * @param {Object} parsedFile - Output from parserService.parseFile()
 * @param {string} content - Raw file content
 * @param {string} fileId - Database file ID
 * @param {string} repositoryId - Database repository ID
 * @returns {Array} Array of chunk objects ready for storage
 */
export function chunkFile(parsedFile, content, fileId, repositoryId) {
  const chunks = [];
  const lines = content.split('\n');
  const coveredLines = new Set();

  // 1. Create chunks for each function
  for (const func of parsedFile.functions) {
    if (!func.body && func.startLine && func.endLine) {
      func.body = lines.slice(func.startLine - 1, func.endLine).join('\n');
    }

    const funcContent = func.body || lines.slice((func.startLine || 1) - 1, func.endLine || func.startLine + 5).join('\n');

    if (funcContent.length < MIN_CHUNK_SIZE) continue;

    // Build context header
    const header = buildContextHeader(parsedFile.path, parsedFile.language, func.name, 'function');

    chunks.push({
      repository_id: repositoryId,
      file_id: fileId,
      content: header + '\n' + truncateContent(funcContent),
      chunk_type: 'function',
      name: func.name,
      language: parsedFile.language,
      start_line: func.startLine,
      end_line: func.endLine,
      metadata: {
        filePath: parsedFile.path,
        params: func.params || [],
        imports: getRelevantImports(parsedFile.imports, funcContent),
      },
    });

    // Mark covered lines
    for (let i = (func.startLine || 1); i <= (func.endLine || func.startLine + 5); i++) {
      coveredLines.add(i);
    }
  }

  // 2. Create chunks for each class
  for (const cls of parsedFile.classes) {
    const classContent = lines.slice((cls.startLine || 1) - 1, cls.endLine || cls.startLine + 10).join('\n');

    if (classContent.length < MIN_CHUNK_SIZE) continue;

    // If class is large, chunk by methods (already done above via functions)
    // Create a class-level overview chunk
    const header = buildContextHeader(parsedFile.path, parsedFile.language, cls.name, 'class');
    const classOverview = buildClassOverview(cls, parsedFile.language);

    chunks.push({
      repository_id: repositoryId,
      file_id: fileId,
      content: header + '\n' + truncateContent(classOverview),
      chunk_type: 'class',
      name: cls.name,
      language: parsedFile.language,
      start_line: cls.startLine,
      end_line: cls.endLine,
      metadata: {
        filePath: parsedFile.path,
        extends: cls.extends,
        methods: (cls.methods || []).map((m) => m.name),
      },
    });

    for (let i = (cls.startLine || 1); i <= (cls.endLine || cls.startLine + 10); i++) {
      coveredLines.add(i);
    }
  }

  // 3. Create module-level chunks for uncovered code
  const uncoveredBlocks = getUncoveredBlocks(lines, coveredLines);
  for (const block of uncoveredBlocks) {
    if (block.content.length < MIN_CHUNK_SIZE) continue;

    const header = buildContextHeader(parsedFile.path, parsedFile.language, null, 'module');

    chunks.push({
      repository_id: repositoryId,
      file_id: fileId,
      content: header + '\n' + truncateContent(block.content),
      chunk_type: 'module',
      name: parsedFile.path.split('/').pop(),
      language: parsedFile.language,
      start_line: block.startLine,
      end_line: block.endLine,
      metadata: {
        filePath: parsedFile.path,
        imports: parsedFile.imports.map((i) => i.source),
      },
    });
  }

  // 4. If no structured chunks were created, chunk the whole file
  if (chunks.length === 0 && content.length > MIN_CHUNK_SIZE) {
    const fileChunks = splitBySize(content, MAX_CHUNK_SIZE);
    let lineOffset = 1;

    for (const chunkContent of fileChunks) {
      const chunkLines = chunkContent.split('\n').length;
      const header = buildContextHeader(parsedFile.path, parsedFile.language, null, 'block');

      chunks.push({
        repository_id: repositoryId,
        file_id: fileId,
        content: header + '\n' + chunkContent,
        chunk_type: 'block',
        name: parsedFile.path.split('/').pop(),
        language: parsedFile.language,
        start_line: lineOffset,
        end_line: lineOffset + chunkLines - 1,
        metadata: { filePath: parsedFile.path },
      });

      lineOffset += chunkLines;
    }
  }

  return chunks;
}

/**
 * Build a context header for a chunk.
 */
function buildContextHeader(filePath, language, name, type) {
  let header = `// File: ${filePath}`;
  if (language) header += ` (${language})`;
  if (name) header += `\n// ${type === 'class' ? 'Class' : 'Function'}: ${name}`;
  return header;
}

/**
 * Build a class overview string.
 */
function buildClassOverview(cls, language) {
  let overview = `class ${cls.name}`;
  if (cls.extends) overview += ` extends ${cls.extends}`;
  overview += ' {\n';

  if (cls.methods && cls.methods.length > 0) {
    for (const method of cls.methods) {
      const params = method.params ? method.params.join(', ') : '';
      overview += `  ${method.name}(${params})\n`;
    }
  }

  overview += '}';
  return overview;
}

/**
 * Get blocks of lines not covered by function/class chunks.
 */
function getUncoveredBlocks(lines, coveredLines) {
  const blocks = [];
  let currentBlock = [];
  let blockStart = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    if (!coveredLines.has(lineNum)) {
      if (blockStart === null) blockStart = lineNum;
      currentBlock.push(lines[i]);
    } else {
      if (currentBlock.length > 0) {
        blocks.push({
          content: currentBlock.join('\n'),
          startLine: blockStart,
          endLine: lineNum - 1,
        });
        currentBlock = [];
        blockStart = null;
      }
    }
  }

  // Final block
  if (currentBlock.length > 0) {
    blocks.push({
      content: currentBlock.join('\n'),
      startLine: blockStart,
      endLine: lines.length,
    });
  }

  return blocks;
}

/**
 * Split text by size for large files without structure.
 */
function splitBySize(text, maxSize) {
  const chunks = [];
  const lines = text.split('\n');
  let current = [];
  let currentSize = 0;

  for (const line of lines) {
    if (currentSize + line.length > maxSize && current.length > 0) {
      chunks.push(current.join('\n'));
      current = [];
      currentSize = 0;
    }
    current.push(line);
    currentSize += line.length + 1;
  }

  if (current.length > 0) {
    chunks.push(current.join('\n'));
  }

  return chunks;
}

/**
 * Truncate content to max chunk size.
 */
function truncateContent(content) {
  if (content.length <= MAX_CHUNK_SIZE) return content;
  return content.substring(0, MAX_CHUNK_SIZE) + '\n// ... (truncated)';
}

/**
 * Get imports relevant to a chunk's content.
 */
function getRelevantImports(imports, chunkContent) {
  return imports
    .filter((imp) => {
      const source = imp.source || '';
      const moduleName = source.split('/').pop();
      return chunkContent.includes(moduleName);
    })
    .map((imp) => imp.source);
}

/**
 * Get chunk statistics for a set of chunks.
 */
export function getChunkStats(chunks) {
  const types = {};
  let totalSize = 0;

  for (const chunk of chunks) {
    const type = chunk.chunk_type || 'unknown';
    types[type] = (types[type] || 0) + 1;
    totalSize += chunk.content.length;
  }

  return {
    total: chunks.length,
    byType: types,
    avgSize: chunks.length > 0 ? Math.round(totalSize / chunks.length) : 0,
    totalCharacters: totalSize,
  };
}
