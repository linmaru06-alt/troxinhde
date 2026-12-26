// Run after vite build. Never fetch production from CI.
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';

const verify = path => {
  assert.match(path, /^\/assets\/[a-zA-Z0-9_.-]+$/);
  const file = statSync('dist' + path);
  assert.ok(file.isFile() && file.size > 0, path);
};
const html = readFileSync('dist/index.html','utf8');
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
assert.ok(assets.some(path => path.endsWith('.js')));
assert.ok(assets.some(path => path.endsWith('.css')));
assets.forEach(verify);
const worker = readFileSync('dist/sw.js','utf8');
const entries = [...worker.matchAll(/url:"\/?(assets\/[^"]+)"/g)];
assert.ok(entries.length > 0);
entries.forEach(match => verify('/'+match[1]));
console.log('Local assets OK', assets.length, 'HTML references,', entries.length,'PWA references');
