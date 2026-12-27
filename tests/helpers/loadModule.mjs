import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path/posix';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const packages = createRequire(import.meta.url);

/** Transpile a module from src/, with the modules it imports, and evaluate it with the given browser globals. */
export function loadModule(path, globals = {}, loaded = new Map()) {
  if (loaded.has(path)) return loaded.get(path);
  const source = readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  loaded.set(path, exports);
  const require = id => id.startsWith('.') ? loadModule(`${join(dirname(path), id)}.ts`, globals, loaded) : packages(id);
  runInNewContext(code, { exports, require, Date, Promise, DOMException, setTimeout, clearTimeout, setInterval, clearInterval, ...globals });
  return exports;
}
