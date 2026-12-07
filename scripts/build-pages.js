#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const publicFiles = [
  'explainer.html', 'calculator.html', 'analytics.js', 'analytics-config.js',
  'analytics-consent.js', 'calc-math.js', 'input-telemetry.js', 'robots.txt', 'sitemap.xml',
  'assets/favicon.svg', 'assets/CoreStory-Logo-Rev-Gold-RGB.svg',
  'assets/ship-math-explainer-og.png', 'assets/ship-math-calculator-og.png'
];
function build(output) {
  if (!output) throw new Error('Usage: node scripts/build-pages.js NEW_OUTPUT_DIRECTORY');
  const key = process.env.SHIP_MATH_POSTHOG_KEY || '';
  const config = require('../src/pages/analytics-config.js');
  if (key && (key !== key.trim() || !config.resolve({ key, host: config.APPROVED_HOST, pageId: 'explainer' }).enabled)) {
    throw new Error('Invalid SHIP_MATH_POSTHOG_KEY; refusing build (value withheld).');
  }
  const out = path.resolve(output);
  const refuseOutput = () => { throw new Error('Output must be a new directory outside the source tree.'); };
  if (fs.existsSync(out) || out === root || out.startsWith(root + path.sep)) refuseOutput();
  let ancestor = path.dirname(out);
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  const realAncestor = fs.realpathSync(ancestor);
  if (realAncestor === root || realAncestor.startsWith(root + path.sep)) refuseOutput();
  fs.mkdirSync(out, { recursive: true });
  for (const name of publicFiles) {
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    let body = fs.readFileSync(path.join(root, 'src/pages', name));
    if (key && name.endsWith('.html')) body = Buffer.from(body.toString().replaceAll(config.KEY_PLACEHOLDER, key));
    fs.writeFileSync(path.join(out, name), body);
  }
  fs.writeFileSync(path.join(out, '404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><title>404 Not Found</title><h1>404 Not Found</h1></html>\n');
  const docker = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  const headers = Object.fromEntries([...docker.matchAll(/add_header ([\w-]+) "([^"]+)" always;/g)].map(m => [m[1], m[2]]));
  const routes = Object.fromEntries(publicFiles.map(file => ['/' + file, { file: '/' + file, cache: true }]));
  routes['/'] = { file: '/explainer.html', cache: false };
  routes['/calculator/'] = { file: '/calculator.html', cache: false };
  for (const m of docker.matchAll(/location = (\/calculator\/[^ ]+) \{\s+try_files (\/[^ ]+) =404;/g)) {
    routes[m[1]] = { file: m[2], cache: false };
  }
  const template = fs.readFileSync(path.join(__dirname, 'pages-worker.mjs'), 'utf8');
  fs.writeFileSync(path.join(out, '_worker.js'), template.replace('null /* BUILD_POLICY */', JSON.stringify({ routes, headers })));
  const ga4 = config.resolveGa4();
  const ga4Status = ga4.enabled ? 'GA4 remains consent-gated.' : 'GA4 disabled: ' + ga4.reason + '.';
  console.error((key ? 'PostHog configured; ' : 'PostHog disabled: no build key; ') + ga4Status);
}
try { build(process.argv[2]); } catch (error) { console.error(error.message); process.exitCode = 1; }