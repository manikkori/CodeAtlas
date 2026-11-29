import {
  extractLiteralString,
  getLoc,
  makeEdge,
  makeNode,
  makeNodeId,
  pluralizeCollectionName,
  traverse,
  unwrapExpression,
} from './nodeHelpers.js';

const MONGOOSE_OPS = new Set([
  'find',
  'findOne',
  'findById',
  'findByIdAndUpdate',
  'findByIdAndDelete',
  'findByIdAndRemove',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'create',
  'insertMany',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'countDocuments',
  'estimatedDocumentCount',
  'exists',
  'aggregate',
  'distinct',
  'bulkWrite',
]);

function extractSchemaTypeName(node) {
  const unwrapped = unwrapExpression(node);
  if (!unwrapped) return 'Mixed';
  if (unwrapped.type === 'Identifier') return unwrapped.name;
  if (unwrapped.type === 'MemberExpression') {
    const prop = unwrapped.property?.name;
    return prop || 'Mixed';
  }
  if (unwrapped.type === 'ArrayExpression') {
    const first = unwrapped.elements?.[0];
    return first ? `[${extractSchemaTypeName(first)}]` : 'Array';
  }
  return 'Mixed';
}

function extractSchemaFields(objExpr) {
  const fields = [];
  const refs = [];
  const node = unwrapExpression(objExpr);
  if (!node || node.type !== 'ObjectExpression') {
    return { fields, refs };
  }

  for (const prop of node.properties || []) {
    if (prop.type !== 'ObjectProperty') continue;
    const fieldName =
      prop.key?.type === 'Identifier'
        ? prop.key.name
        : extractLiteralString(prop.key);
    if (!fieldName) continue;

    const rawVal = unwrapExpression(prop.value);
    let fieldType = 'Mixed';
    let ref = null;
    let required = false;
    let unique = false;

    const inspectConfigObj = (cfgNode) => {
      for (const cfgProp of cfgNode.properties || []) {
        if (cfgProp.type !== 'ObjectProperty') continue;
        const keyName =
          cfgProp.key?.type === 'Identifier'
            ? cfgProp.key.name
            : extractLiteralString(cfgProp.key);
        if (keyName === 'type') {
          fieldType = extractSchemaTypeName(cfgProp.value);
        } else if (keyName === 'ref') {
          ref = extractLiteralString(cfgProp.value);
        } else if (keyName === 'required' && cfgProp.value?.type === 'BooleanLiteral') {
          required = cfgProp.value.value;
        } else if (keyName === 'unique' && cfgProp.value?.type === 'BooleanLiteral') {
          unique = cfgProp.value.value;
        }
      }
    };

    if (rawVal?.type === 'ObjectExpression') {
      inspectConfigObj(rawVal);
    } else if (rawVal?.type === 'ArrayExpression' && rawVal.elements?.[0]) {
      const inner = unwrapExpression(rawVal.elements[0]);
      if (inner?.type === 'ObjectExpression') {
        inspectConfigObj(inner);
        fieldType = `[${fieldType}]`;
      } else {
        fieldType = `[${extractSchemaTypeName(inner)}]`;
      }
    } else {
      fieldType = extractSchemaTypeName(rawVal);
    }

    if (ref) {
      refs.push({ field: fieldName, targetModel: ref });
    }
    fields.push({ name: fieldName, type: fieldType, ref, required, unique });
  }

  return { fields, refs };
}

function isSchemaConstructor(newExpr) {
  const callee = unwrapExpression(newExpr?.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier' && callee.name === 'Schema') return true;
  if (
    callee.type === 'MemberExpression' &&
    callee.object?.type === 'Identifier' &&
    callee.object.name === 'mongoose' &&
    callee.property?.type === 'Identifier' &&
    callee.property.name === 'Schema'
  ) {
    return true;
  }
  return false;
}

function isMongooseModelCall(callExpr) {
  const callee = unwrapExpression(callExpr?.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier' && callee.name === 'model') return true;
  if (
    callee.type === 'MemberExpression' &&
    callee.object?.type === 'Identifier' &&
    callee.object.name === 'mongoose' &&
    callee.property?.type === 'Identifier' &&
    callee.property.name === 'model'
  ) {
    return true;
  }
  return false;
}

function findEnclosingBackendNode(file, line, candidateNodes) {
  const inFile = candidateNodes.filter(
    (n) =>
      n.file === file &&
      (n.type === 'controller' || n.type === 'middleware') &&
      line >= n.startLine &&
      line <= n.endLine
  );
  if (inFile.length > 0) {
    inFile.sort((a, b) => a.endLine - a.startLine - (b.endLine - b.startLine));
    return inFile[0];
  }
  return null;
}

/**
 * Pure Extractor 3: extracts Mongoose schemas, models, collections, and controller uses_model edges.
 */
export function extractMongoose(parsedFiles, symbolTable, existingNodes = []) {
  const nodesMap = new Map();
  const edgesMap = new Map();
  const modelsByFileAndName = new Map(); // `${file}::${localVarOrExport}` -> modelNode
  const modelsByModelName = new Map(); // modelName -> modelNode

  function addNode(node) {
    if (!nodesMap.has(node.id)) {
      nodesMap.set(node.id, node);
    }
    return nodesMap.get(node.id);
  }

  function addEdge(edge) {
    if (!edgesMap.has(edge.id)) {
      edgesMap.set(edge.id, edge);
    }
  }

  // Pass 1: find Schema definitions and mongoose.model(...) calls
  for (const pf of parsedFiles) {
    const schemas = new Map(); // varName -> { fields, refs, startLine, endLine }

    traverse(pf.ast, {
      VariableDeclarator(path) {
        const init = unwrapExpression(path.node.init);
        if (
          path.node.id?.type === 'Identifier' &&
          init?.type === 'NewExpression' &&
          isSchemaConstructor(init)
        ) {
          const { fields, refs } = extractSchemaFields(init.arguments?.[0]);
          const loc = getLoc(path.node);
          schemas.set(path.node.id.name, {
            fields,
            refs,
            startLine: loc.startLine,
            endLine: loc.endLine,
          });
        }
      },
    });

    traverse(pf.ast, {
      CallExpression(path) {
        if (!isMongooseModelCall(path.node)) return;
        const modelName = extractLiteralString(path.node.arguments?.[0]);
        if (!modelName) return;

        const schemaArg = unwrapExpression(path.node.arguments?.[1]);
        const explicitCollection = extractLiteralString(path.node.arguments?.[2]);
        let schemaInfo = { fields: [], refs: [] };

        if (schemaArg?.type === 'Identifier' && schemas.has(schemaArg.name)) {
          schemaInfo = schemas.get(schemaArg.name);
        } else if (
          schemaArg?.type === 'NewExpression' &&
          isSchemaConstructor(schemaArg)
        ) {
          schemaInfo = extractSchemaFields(schemaArg.arguments?.[0]);
        }

        const loc = getLoc(path.node);
        const startLine = schemaInfo.startLine
          ? Math.min(schemaInfo.startLine, loc.startLine)
          : loc.startLine;
        const endLine = loc.endLine;

        const collectionName =
          explicitCollection || pluralizeCollectionName(modelName);

        const modelNode = addNode(
          makeNode({
            id: makeNodeId('model', pf.path, modelName),
            type: 'model',
            label: modelName,
            file: pf.path,
            startLine,
            endLine,
            meta: {
              modelName,
              fields: schemaInfo.fields,
              refs: schemaInfo.refs,
            },
          })
        );

        const collectionNode = addNode(
          makeNode({
            id: makeNodeId('collection', pf.path, collectionName),
            type: 'collection',
            label: collectionName,
            file: pf.path,
            startLine: loc.startLine,
            endLine: loc.endLine,
            meta: { collectionName, modelName },
          })
        );

        addEdge(
          makeEdge({
            from: modelNode.id,
            to: collectionNode.id,
            type: 'queries',
            meta: { collectionName },
          })
        );

        modelsByModelName.set(modelName, modelNode);
        modelsByFileAndName.set(`${pf.path}::${modelName}`, modelNode);

        // Bind enclosing variable declarator if any: const User = mongoose.model('User', ...)
        const parent = path.parent;
        if (
          parent?.type === 'VariableDeclarator' &&
          parent.id?.type === 'Identifier'
        ) {
          modelsByFileAndName.set(`${pf.path}::${parent.id.name}`, modelNode);
        }
        // Default/CJS export binding
        modelsByFileAndName.set(`${pf.path}::default`, modelNode);
      },
    });
  }

  function resolveModelIdentifier(filePath, identifierName) {
    if (!identifierName) return null;
    if (modelsByFileAndName.has(`${filePath}::${identifierName}`)) {
      return modelsByFileAndName.get(`${filePath}::${identifierName}`);
    }

    const resolved = symbolTable.resolveSymbol(filePath, identifierName);
    if (resolved) {
      const byExact =
        modelsByFileAndName.get(`${resolved.file}::${resolved.name}`) ||
        modelsByFileAndName.get(`${resolved.file}::default`);
      if (byExact) return byExact;
    }

    return null;
  }

  // Pass 2: detect Model.<operation>(...) and doc.save() calls in controllers/middlewares
  for (const pf of parsedFiles) {
    const localInstances = new Map(); // instanceVar -> modelNode

    traverse(pf.ast, {
      VariableDeclarator(path) {
        const init = unwrapExpression(path.node.init);
        if (
          path.node.id?.type === 'Identifier' &&
          init?.type === 'NewExpression' &&
          init.callee?.type === 'Identifier'
        ) {
          const modelNode = resolveModelIdentifier(pf.path, init.callee.name);
          if (modelNode) {
            localInstances.set(path.node.id.name, modelNode);
          }
        }
      },

      CallExpression(path) {
        const callee = unwrapExpression(path.node.callee);
        if (callee?.type !== 'MemberExpression' || callee.computed) return;
        const propName =
          callee.property?.type === 'Identifier' ? callee.property.name : null;
        if (!propName) return;

        let targetModel = null;
        let operation = null;

        if (callee.object?.type === 'Identifier' && MONGOOSE_OPS.has(propName)) {
          targetModel = resolveModelIdentifier(pf.path, callee.object.name);
          operation = propName;
        } else if (
          callee.object?.type === 'Identifier' &&
          propName === 'save' &&
          localInstances.has(callee.object.name)
        ) {
          targetModel = localInstances.get(callee.object.name);
          operation = 'save';
        }

        if (!targetModel) return;

        const line = getLoc(path.node).startLine;
        const callerNode =
          findEnclosingBackendNode(pf.path, line, existingNodes) ||
          makeNode({
            id: makeNodeId('file', pf.path, 1),
            type: 'file',
            label: pf.path,
            file: pf.path,
            startLine: 1,
            endLine: pf.lineCount,
          });

        addEdge(
          makeEdge({
            id: `uses_model:${callerNode.id}->${targetModel.id}:${operation}:${line}`,
            from: callerNode.id,
            to: targetModel.id,
            type: 'uses_model',
            meta: { operation, line },
          })
        );
      },
    });
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
    modelsByModelName,
  };
}
