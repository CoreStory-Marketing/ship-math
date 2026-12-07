import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
test('review build is a closed public-file allowlist with working local assets', () => {
  assert.ok(existsSync('scripts/build.mjs'), 'review builder exists');
  const run = spawnSync(process.execPath, ['scripts/build.mjs'], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const files = readdirSync('site', {recursive: true});
  assert.ok(files.includes('index.html'));
  assert.ok(files.includes('proof-first.html'));
  assert.ok(!files.some(f => /(?:docs|test|scripts|README|manifest|bundle)/.test(f)));
  for (const page of ['index.html', 'proof-first.html']) {
    const html = readFileSync(`site/${page}`, 'utf8');
    for (const [, target] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(https?:|data:|#)/.test(target)) continue;
      assert.ok(existsSync(resolve('site', target)), target);
    }
  }
  const cssPath = 'site/vendor/brand/dist/tokens.css';
  for (const [, path] of readFileSync(cssPath, 'utf8').matchAll(/url\("([^"]+)"\)/g)) assert.ok(existsSync(resolve(dirname(cssPath),path)), path);
});
