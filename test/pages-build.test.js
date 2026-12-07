'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const publicFiles = [
  'explainer.html', 'calculator.html', 'analytics.js', 'analytics-config.js',
  'analytics-consent.js', 'calc-math.js', 'input-telemetry.js', 'robots.txt', 'sitemap.xml',
  'assets/favicon.svg', 'assets/CoreStory-Logo-Rev-Gold-RGB.svg',
  'assets/ship-math-explainer-og.png', 'assets/ship-math-calculator-og.png'
];
function build(t, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-pages-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, 'public');
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/build-pages.js'), out], {
    encoding: 'utf8', env: { ...process.env, SHIP_MATH_POSTHOG_KEY: '', ...env }
  });
  return { out, ...result };
}
async function workerAt(out) {
  const source = fs.readFileSync(path.join(out, '_worker.js'), 'utf8');
  return (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
}
function files(dir) {
  return fs.readdirSync(dir, { recursive: true }).filter(p => fs.statSync(path.join(dir, p)).isFile()).sort();
}
test('Pages build packages only reviewed public files and leaves source bytes unchanged', t => {
  const result = build(t);
  assert.equal(result.status, 0, 'Pages build command must succeed');
  assert.deepEqual(files(result.out), [...publicFiles, '404.html', '_worker.js'].sort());
  for (const name of publicFiles) {
    assert.deepEqual(fs.readFileSync(path.join(result.out, name)), fs.readFileSync(path.join(root, 'src/pages', name)), name);
  }
  assert.match(result.stderr, /PostHog disabled/);
  assert.match(result.stderr, /GA4 disabled: enhanced_measurement_unverified/);
});

test('build config injects only a valid operator-provided browser key, without logging it', t => {
  const key = 'phc_' + 'T'.repeat(40);
  const result = build(t, { SHIP_MATH_POSTHOG_KEY: key });
  assert.equal(result.status, 0);
  for (const page of ['explainer.html', 'calculator.html']) {
    const html = fs.readFileSync(path.join(result.out, page), 'utf8');
    assert.ok(html.includes("key:'" + key + "'"));
    assert.ok(!html.includes('phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY'));
    assert.ok(fs.readFileSync(path.join(root, 'src/pages', page), 'utf8').includes('phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY'));
  }
  assert.ok(!(result.stdout + result.stderr).includes(key), 'key must not appear in build diagnostics');
  assert.match(result.stderr, /PostHog configured/);
  assert.deepEqual(fs.readFileSync(path.join(result.out, 'analytics-config.js')), fs.readFileSync(path.join(root, 'src/pages/analytics-config.js')));
  for (const invalid of ['broken', 'phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY', key + "';alert(1)", ' ' + key]) {
    const bad = build(t, { SHIP_MATH_POSTHOG_KEY: invalid });
    assert.notEqual(bad.status, 0);
    assert.ok(!fs.existsSync(bad.out), 'invalid config must fail before any output is written');
    assert.ok(!(bad.stdout + bad.stderr).includes(invalid));
  }
});

test('packaging is deterministic and refuses existing outputs or source-tree destinations', t => {
  const a = build(t); const b = build(t);
  assert.equal(a.status, 0); assert.equal(b.status, 0);
  for (const file of files(a.out)) assert.deepEqual(fs.readFileSync(path.join(a.out, file)), fs.readFileSync(path.join(b.out, file)), file);
  fs.writeFileSync(path.join(a.out, 'private-sentinel.txt'), 'do not publish');
  for (const out of [a.out, root, path.join(root, 'src/pages/generated')]) {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/build-pages.js'), out], { encoding: 'utf8', env: { ...process.env, SHIP_MATH_POSTHOG_KEY: '' } });
    assert.notEqual(result.status, 0, 'must refuse unsafe output');
    assert.match(result.stderr, /Output must be a new directory outside the source tree/);
  }
  assert.equal(fs.readFileSync(path.join(a.out, 'private-sentinel.txt'), 'utf8'), 'do not publish');
});

test('Pages worker preserves nginx route, method, security and cache semantics without an origin', async t => {
  const result = build(t);
  const worker = await workerAt(result.out);
  assert.equal(typeof worker.fetch, 'function', 'generated worker must serve requests');
  const docker = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  const security = Object.fromEntries([...docker.matchAll(/add_header ([\w-]+) "([^"]+)" always;/g)].map(m => [m[1].toLowerCase(), m[2]]));
  const calls = [];
  const env = { ASSETS: { fetch: async req => {
    const url = new URL(req.url); calls.push(url.pathname);
    const file = url.pathname === '/explainer' ? 'explainer.html' : url.pathname === '/calculator' ? 'calculator.html' : url.pathname.slice(1);
    const body = fs.readFileSync(path.join(result.out, file));
    return new Response(req.method === 'HEAD' ? null : body, { headers: { 'Content-Type': file.endsWith('.html') ? 'text/html' : 'application/octet-stream', 'Access-Control-Allow-Origin': '*' } });
  } } };
  const aliases = [...docker.matchAll(/location = (\/calculator\/[^ ]+) \{\s+try_files (\/[^ ]+) =404;/g)].map(m => [m[1], m[2].slice(1)]);
  const routes = [['/', 'explainer.html'], ['/calculator/', 'calculator.html'], ...publicFiles.map(p => ['/' + p, p]), ...aliases];
  for (const [route, file] of routes) {
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(new Request('https://example.test' + route + '?utm_source=test', { method }), env);
      assert.equal(response.status, 200, route);
      assert.equal(await response.text(), method === 'HEAD' ? '' : fs.readFileSync(path.join(result.out, file), 'utf8'), route);
      for (const [name, value] of Object.entries(security)) assert.equal(response.headers.get(name), value, route + ' ' + name);
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      const exact = route === '/' || route === '/calculator/' || aliases.some(([alias]) => alias === route);
      assert.equal(response.headers.get('cache-control'), exact ? null : 'public, max-age=300', route);
    }
  }
  const redirect = await worker.fetch(new Request('https://example.test/calculator?utm_source=test'), env);
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/calculator/'); // nginx return discards query
  for (const method of ['GET', 'HEAD']) {
    const health = await worker.fetch(new Request('https://example.test/healthz', { method }), env);
    assert.equal(health.status, 200);
    assert.match(health.headers.get('content-type'), /^text\/plain/);
    assert.equal(await health.text(), method === 'HEAD' ? '' : 'ok\n');
    assert.equal(health.headers.get('cache-control'), null);
  }
  for (const route of ['/missing', '/missing/', '/explainer', '/calculator/no.js', '/calculator/assets/ship-math-calculator-og.png', '/README.md', '/.git/config', '/private-data/store.db', '/src/site.config.json', '/_worker.js', '/404.html', '/assets/']) {
    const response = await worker.fetch(new Request('https://example.test' + route), env);
    assert.equal(response.status, 404, route);
    for (const [name, value] of Object.entries(security)) assert.equal(response.headers.get(name), value);
    assert.equal(response.headers.get('cache-control'), null);
  }
  assert.equal((await worker.fetch(new Request('https://example.test/analytics.js', { method: 'POST' }), env)).status, 405);
});