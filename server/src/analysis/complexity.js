import { traverse } from './nodeHelpers.js';

/**
 * Computes approximate cyclomatic complexity for a parsed Babel AST.
 * Starts at 1 and adds 1 per branching/decision construct.
 */
export function computeAstComplexity(ast) {
  if (!ast) return 1;
  let complexity = 1;

  traverse(ast, {
    IfStatement() {
      complexity += 1;
    },
    ConditionalExpression() {
      complexity += 1;
    },
    ForStatement() {
      complexity += 1;
    },
    ForInStatement() {
      complexity += 1;
    },
    ForOfStatement() {
      complexity += 1;
    },
    WhileStatement() {
      complexity += 1;
    },
    DoWhileStatement() {
      complexity += 1;
    },
    CatchClause() {
      complexity += 1;
    },
    SwitchCase(path) {
      if (path.node.test !== null) {
        complexity += 1;
      }
    },
    LogicalExpression(path) {
      if (
        path.node.operator === '&&' ||
        path.node.operator === '||' ||
        path.node.operator === '??'
      ) {
        complexity += 1;
      }
    },
  });

  return complexity;
}
