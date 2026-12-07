#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [origin, artifact, evidence] = process.argv.slice(2);
assert.ok(origin && artifact && evidence, 'Usage: node scripts/verify-pages.mjs ORIGIN ARTIFACT EVIDENCE_JSON');
const docker = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
const headers = Object.fromEntries([...docker.matchAll(/add_header ([\w-]+) "([^"]+)" always;/g)].map(m => [m[1].toLowerCase(), m[2]]));
const aliases = [...docker.matchAll(/location = (\/calculator\/[^ ]+) \{\s+try_files (\/[^ ]+) =404;/g)].map(m => [m[1], m[2].slice(1)]);
const files = fs.readdirSync(artifact, { recursive: true }).filter(p => fs.statSync(path.join(artifact, p)).isFile() && !['404.html', '_worker.js'].includes(p)).sort();
const cases = [
  ...[['/', 'explainer.html'], ['/calculator/', 'calculator.html'], ...files.map(p => ['/' + p, p]), ...aliases].map(([route, file]) => ({ route, file, status: 200 })),
  { route: '/healthz', status: 200, body: 'ok\n' },
  { route: '/calculator', status: 301, location: '/calculator/' },
  ...['/missing', '/missing/', '/explainer', '/calculator/no.js', '/calculator/assets/ship-math-calculator-og.png', '/README.md', '/.git/config', '/private-data/store.db', '/src/site.config.json', '/_worker.js', '/_headers', '/_redirects', '/404.html'].map(route => ({ route, status: 404 }))
];
const results = [];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
try {
  for (const c of cases) for (const method of ['GET', 'HEAD']) {
    const response = await fetch(new URL(c.route + '?utm_source=route-smoke', origin), { method, redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const body = Buffer.from(await response.arrayBuffer());
    const result = { path: c.route, method, status: response.status, headers: Object.fromEntries(response.headers), sha256: hash(body) };
    results.push(result);
    assert.equal(response.status, c.status, `${method} ${c.route}`);
    for (const [name, value] of Object.entries(headers)) assert.equal(response.headers.get(name), value, c.route + ' ' + name);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    if (c.location) assert.equal(response.headers.get('location'), c.location);
    const cache = c.file && c.route !== '/' && c.route !== '/calculator/' && !aliases.some(([a]) => a === c.route);
    assert.equal(response.headers.get('cache-control'), cache ? 'public, max-age=300' : null, c.route);
    if (method === 'HEAD') assert.equal(body.length, 0);
    else if (c.file) assert.equal(hash(body), hash(fs.readFileSync(path.join(artifact, c.file))), c.route);
    else if (c.body) assert.equal(body.toString(), c.body);
    if (c.file?.endsWith('.js')) assert.match(response.headers.get('content-type'), /javascript/);
    if (c.file?.endsWith('.svg')) assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
    if (c.file?.endsWith('.png')) assert.match(response.headers.get('content-type'), /image\/png/);
    if (c.file?.endsWith('.html')) assert.match(response.headers.get('content-type'), /text\/html/);
    if (c.route === '/healthz') assert.match(response.headers.get('content-type'), /^text\/plain/);
  }
  fs.writeFileSync(evidence, JSON.stringify({ origin, passed: results.length, results }, null, 2) + '\n');
  console.log(`${results.length} route/method cases passed; response bytes and headers verified.`);
} catch (error) {
  fs.writeFileSync(evidence, JSON.stringify({ origin, error: error.message, results }, null, 2) + '\n');
  throw error;
}