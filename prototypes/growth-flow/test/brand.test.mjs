import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
test('pinned brand bytes verify offline against their manifest', () => {
  assert.ok(existsSync('scripts/brand.mjs'), 'brand verifier exists');
  const r = spawnSync(process.execPath, ['scripts/brand.mjs', '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const manifest = JSON.parse(readFileSync('brand-manifest.json'));
  assert.equal(manifest.commit, 'd74fb4ec3fbb860f57d3af335110cf701cf2aaab');
  assert.ok(manifest.files.some(f => f.source === 'dist/tokens.css'));
  assert.equal(manifest.files.length, 10);
  assert.ok(manifest.files.every(f => !f.source.includes('/components/')));
  for (const path of ['vendor/brand/design-system/components/bundle.js', 'vendor/brand/design-system/components/bundle.css']) assert.equal(existsSync(path), false);
  assert.ok(manifest.files.some(f => f.source.endsWith('OFL-Roboto.txt')));
  assert.ok(manifest.files.some(f => f.source.endsWith('OFL-RobotoCondensed.txt')));
});
