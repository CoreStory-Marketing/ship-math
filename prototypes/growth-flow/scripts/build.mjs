import { readFileSync, rmSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
const root = resolve(import.meta.dirname, '..');
execFileSync(process.execPath, [resolve(root, 'scripts/brand.mjs'), '--check'], {stdio:'inherit'});
const manifest = JSON.parse(readFileSync(resolve(root, 'brand-manifest.json')));
const files = ['index.html','proof-first.html','robots.txt','assets/site.css','assets/app.mjs','assets/calculator.mjs','assets/share.mjs', ...manifest.files.map(f => f.target)];
const out = resolve(root, 'site');
// Only this disposable generated directory is replaced.
rmSync(out, {recursive:true, force:true});
for (const file of files) {
  const target = resolve(out, file);
  mkdirSync(dirname(target), {recursive:true});
  copyFileSync(resolve(root, file), target);
}
console.log(`Built ${files.length} allowlisted review files in ${out}`);
