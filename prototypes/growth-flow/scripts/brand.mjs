import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const manifest = JSON.parse(readFileSync(new URL('../brand-manifest.json', import.meta.url)));
const root = resolve(import.meta.dirname, '..');
const sourceArg = process.argv.indexOf('--source');
const source = sourceArg >= 0 ? process.argv[sourceArg + 1] : null;
const sync = process.argv.includes('--sync');
if (sync && !source) throw new Error('--sync requires --source <brand checkout>');
if (source) {
  const ref = manifest.releaseTag || manifest.commit;
  const commit = execFileSync('git', ['-C', source, 'rev-parse', `${ref}^{commit}`], { encoding: 'utf8' }).trim();
  if (commit !== manifest.commit) throw new Error('Brand revision mismatch');
}
for (const entry of manifest.files) {
  const target = resolve(root, entry.target);
  if (!target.startsWith(root + '/vendor/')) throw new Error('Target outside vendor');
  const bytes = source ? execFileSync('git', ['-C', source, 'show', `${manifest.commit}:${entry.source}`], { maxBuffer: 8e6 }) : readFileSync(target);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== entry.sha256) throw new Error(`Hash mismatch: ${entry.target}`);
  if (sync) { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, bytes); }
  const localHash = createHash('sha256').update(readFileSync(target)).digest('hex');
  if (localHash !== entry.sha256) throw new Error(`Vendored hash mismatch: ${entry.target}`);
}
console.log(`Verified ${manifest.files.length} pinned brand files (${manifest.commit}).`);
