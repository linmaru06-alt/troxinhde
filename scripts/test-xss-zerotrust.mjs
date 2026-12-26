import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateSessionSignature, verifySessionSignature } from '../src/lib/security/sessionIntegrity.ts';
import { createRequire } from 'node:module';
const user = { id: 'test', role: 'renter' };
const signature = generateSessionSignature(user);
assert(verifySessionSignature(user, signature));
assert(!verifySessionSignature({...user,role:'admin'}, signature));
const bundle = await build({
  entryPoints:['src/components/ui/Badge.tsx'], bundle:true, write:false,
  packages:'external', platform:'node',format:'cjs'
});
const mod = {exports:{}};
new Function('module','require',bundle.outputFiles[0].text)(mod,createRequire(import.meta.url));
const markup = renderToStaticMarkup(createElement(mod.exports.Badge,{},'<b>Kiểm thử</b>'));
assert(markup.includes('&lt;b&gt;Kiểm thử&lt;/b&gt;'));
console.log('Badge text escaping and session integrity checks passed');
