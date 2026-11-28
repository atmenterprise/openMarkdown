import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

/** Transpile a dependency-free module from src/ and evaluate it with the given browser globals. */
export function loadModule(path, globals = {}) {
  const source = readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, Date, Promise, DOMException, setTimeout, clearTimeout, setInterval, clearInterval, ...globals });
  return exports;
}
