import { parse } from '@babel/parser';

export const ANALYZABLE_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
]);

const BASE_PLUGINS = ['jsx', 'typescript', 'decorators-legacy', 'classProperties'];
const TS_NO_JSX_PLUGINS = ['typescript', 'decorators-legacy', 'classProperties'];

/**
 * Checks whether a project file path has a JS/TS extension supported by the parser.
 */
export function isAnalyzableFile(filePath) {
  const lower = String(filePath || '').toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx <= 0) return false;
  return ANALYZABLE_EXTENSIONS.has(lower.slice(dotIdx));
}

function parseSingleFile(filePath, content) {
  const options = {
    sourceType: 'unambiguous',
    plugins: BASE_PLUGINS,
    errorRecovery: true,
    allowReturnOutsideFunction: true,
  };

  try {
    const ast = parse(content, options);
    if (ast.errors?.length > 0 && ast.program.body.length === 0) {
      throw new Error(ast.errors[0]?.message || 'Unable to parse file AST.');
    }
    return ast;
  } catch (primaryErr) {
    if (filePath.toLowerCase().endsWith('.ts')) {
      const tsAst = parse(content, {
        ...options,
        plugins: TS_NO_JSX_PLUGINS,
      });
      if (tsAst.errors?.length > 0 && tsAst.program.body.length === 0) {
        throw primaryErr;
      }
      return tsAst;
    }
    throw primaryErr;
  }
}

/**
 * Parses all JS/JSX/MJS/CJS/TS/TSX project files into Babel ASTs without executing code.
 */
export function parseProjectFiles(files) {
  const parsedFiles = [];
  const warnings = [];

  for (const file of files || []) {
    if (!isAnalyzableFile(file.path)) {
      continue;
    }

    try {
      const ast = parseSingleFile(file.path, file.content || '');
      parsedFiles.push({
        path: file.path,
        language: file.language,
        size: file.size || 0,
        lineCount: file.lineCount || 1,
        content: file.content || '',
        ast,
      });
    } catch (err) {
      warnings.push({
        code: 'PARSE_ERROR',
        file: file.path,
        message: err?.message || 'Failed to parse file.',
      });
    }
  }

  return { parsedFiles, warnings };
}
