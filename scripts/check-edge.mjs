// Parse and bundle internal imports only. Deno remote modules stay external.
import {readdirSync} from 'node:fs';
import {build} from 'esbuild';
const root='supabase/functions/';
const entryPoints=readdirSync(root, {withFileTypes:true})
  .filter(d=>d.isDirectory() && !d.name.startsWith('_'))
  .map(d=>root+d.name+'/index.ts');
await build({entryPoints, bundle:true, write:false, outdir:'out', format:'esm', platform:'neutral', packages:'external'});
console.log('Parsed Edge Functions:',entryPoints.length);
