/**
 * Every PascalCase JSX tag must be imported or defined in the same file.
 * Catches "X is not defined" crashes such as Dialog rendered without an import.
 *
 *   node scripts/assert-jsx-defined.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';

const ROOT = path.resolve('src');

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'range' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments') continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) walk(item, visit);
    } else if (child && typeof child.type === 'string') {
      walk(child, visit);
    }
  }
}

function collectPattern(pattern, names) {
  if (!pattern) return;
  if (pattern.type === 'Identifier') names.add(pattern.name);
  else if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties || []) {
      if (prop.type === 'RestElement') collectPattern(prop.argument, names);
      else if (prop.type === 'ObjectProperty') collectPattern(prop.value, names);
    }
  } else if (pattern.type === 'ArrayPattern') {
    for (const item of pattern.elements || []) collectPattern(item, names);
  } else if (pattern.type === 'AssignmentPattern') collectPattern(pattern.left, names);
  else if (pattern.type === 'RestElement') collectPattern(pattern.argument, names);
}

function jsxRoot(name) {
  if (!name) return null;
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXMemberExpression') return jsxRoot(name.object);
  return null;
}

function definedIn(file) {
  const source = fs.readFileSync(file, 'utf8');
  let ast;
  try {
    ast = parse(source, { sourceType: 'module', plugins: ['jsx'], errorRecovery: false });
  } catch (error) {
    return { error: error.message, missing: [] };
  }
  const names = new Set();
  const used = [];
  walk(ast, (node) => {
    if (node.type === 'ImportDeclaration') {
      for (const spec of node.specifiers || []) {
        if (spec.local?.name) names.add(spec.local.name);
      }
    } else if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      if (node.id?.name) names.add(node.id.name);
      for (const param of node.params || []) collectPattern(param, names);
    } else if (node.type === 'VariableDeclarator') {
      collectPattern(node.id, names);
    } else if (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') {
      for (const param of node.params || []) collectPattern(param, names);
    } else if (node.type === 'CatchClause') {
      collectPattern(node.param, names);
    } else if (node.type === 'JSXOpeningElement') {
      const root = jsxRoot(node.name);
      if (root && /^[A-Z]/.test(root)) {
        used.push({ name: root, line: node.loc?.start?.line || 0 });
      }
    }
  });
  const missing = [];
  const seen = new Set();
  for (const item of used) {
    if (names.has(item.name) || seen.has(item.name)) continue;
    seen.add(item.name);
    missing.push(item);
  }
  return { missing };
}

const files = walkFiles(ROOT);
const problems = [];
for (const file of files) {
  const result = definedIn(file);
  const rel = path.relative(process.cwd(), file);
  if (result.error) {
    problems.push(`${rel}: parse error: ${result.error}`);
    continue;
  }
  for (const item of result.missing) {
    problems.push(`${rel}:${item.line} <${item.name}> is used but not imported or defined`);
  }
}

if (problems.length) {
  console.error(`assert-jsx-defined: ${problems.length} missing component(s)`);
  for (const line of problems) console.error(line);
  process.exit(1);
}
console.log(`assert-jsx-defined: ok (${files.length} files)`);
