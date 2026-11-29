import traversePkg from '@babel/traverse';

export const traverse =
  typeof traversePkg === 'function'
    ? traversePkg
    : traversePkg?.default?.default || traversePkg?.default;

/**
 * Formats node IDs according to the stable contract: "<type>:<file>:<name-or-startLine>".
 */
export function makeNodeId(type, file, nameOrLine) {
  return `${type}:${file}:${nameOrLine}`;
}

/**
 * Creates a normalized graph node matching the stable data contract.
 */
export function makeNode({ id, type, label, file, startLine = 1, endLine = 1, meta = {} }) {
  return {
    id: id || makeNodeId(type, file, startLine),
    type,
    label: String(label || ''),
    file: String(file || ''),
    startLine: Number(startLine) || 1,
    endLine: Number(endLine) || Number(startLine) || 1,
    meta,
  };
}

/**
 * Formats deterministic edge IDs.
 */
export function makeEdgeId(type, from, to) {
  return `${type}:${from}->${to}`;
}

/**
 * Creates a normalized graph edge matching the stable data contract.
 */
export function makeEdge({ id, from, to, type, meta = {} }) {
  return {
    id: id || makeEdgeId(type, from, to),
    from,
    to,
    type,
    meta,
  };
}

/**
 * Extracts 1-based line bounds from a Babel AST node.
 */
export function getLoc(astNode) {
  const startLine = astNode?.loc?.start?.line || 1;
  const endLine = astNode?.loc?.end?.line || startLine;
  return { startLine, endLine };
}

/**
 * Unwraps TypeScript cast/assertion/parenthesized expressions to get the underlying AST node.
 */
export function unwrapExpression(node) {
  let current = node;
  while (
    current &&
    (current.type === 'TSAsExpression' ||
      current.type === 'TSTypeAssertion' ||
      current.type === 'TSNonNullExpression' ||
      current.type === 'TSSatisfiesExpression' ||
      current.type === 'ParenthesizedExpression')
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * Joins an Express mount prefix and route sub-path into a normalized URL path.
 */
export function joinRoutePaths(prefix, routePath) {
  const p1 = String(prefix || '').trim();
  const p2 = String(routePath || '').trim();

  if (!p1 && !p2) return '/';
  const raw = `${p1}/${p2}`.replace(/\/+/g, '/');
  if (raw === '/') return '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : withLeading;
}

/**
 * Extracts a string literal path from a Babel AST node, returning null if dynamic.
 */
export function extractLiteralString(astNode) {
  const node = unwrapExpression(astNode);
  if (!node) return null;
  if (node.type === 'StringLiteral') {
    return node.value;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join('');
  }
  return null;
}

/**
 * Infers a lowercase pluralized MongoDB collection name matching Mongoose defaults.
 */
export function pluralizeCollectionName(modelName) {
  const lower = String(modelName || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.endsWith('s') || lower.endsWith('x') || lower.endsWith('z') || lower.endsWith('ch') || lower.endsWith('sh')) {
    return lower.endsWith('s') ? lower : `${lower}es`;
  }
  if (/[^aeiou]y$/.test(lower)) {
    return `${lower.slice(0, -1)}ies`;
  }
  return `${lower}s`;
}
