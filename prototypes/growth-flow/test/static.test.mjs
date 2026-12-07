import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const read = path => existsSync(path) ? readFileSync(path, 'utf8') : '';
for (const page of ['index.html', 'proof-first.html']) {
  test(`${page}: accessible, private-by-default review flow`, () => {
    const html = read(page);
    assert.ok(html.includes('<!doctype html>'), 'page exists');
    for (const part of ['noindex, nofollow', 'Review prototype', 'not production', 'Illustrative', 'Estimate one ticket', 'See a real example', 'id="calculator"', 'id="proof"', 'id="try"', 'id="share-dialog"', '<dialog', 'aria-labelledby="share-title"', 'Download CoreStory free', 'Share CoreStory with your team', 'Runs locally. Bring your own model key; provider charges may apply.', 'https://get.corestory.ai/', 'https://corestory.ai/codebases/idempiere', '#L2644-L2657', 'vendor/brand/dist/tokens.css', 'assets/app.mjs', 'name="viewport"', 'connect-src \'none\'', 'form-action \'none\'']) assert.ok(html.includes(part), part);
    assert.ok(html.includes('For a payment that reaches the processed-payment branch without a bank-statement link'), 'rule states branch scope');
    assert.ok(html.includes('#L2614-L2616'), 'source includes bank-statement guard');
    assert.ok(html.includes('Earlier validation and status checks can reject voiding'), 'no blanket voiding claim');
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.doesNotMatch(html, /<[^>]+(?:src|href)="https?:[^\"]+"[^>]*(?:rel="stylesheet"|<script)/);
    assert.doesNotMatch(html, /<input[^>]+name=/, 'no form URL serialization');
    assert.doesNotMatch(html, /bundle\.(?:css|js)/, 'remote-font / React bundle excluded');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size, 'unique IDs');
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), `anchor ${id}`);
  });
}
test('variants reorder the same proof and calculator, with subtle cross-links', () => {
  const estimate = read('index.html'), proof = read('proof-first.html');
  assert.ok(estimate.includes('What could AI-assisted work save on one ticket?'));
  assert.ok(estimate.indexOf('id="calculator"') < estimate.indexOf('id="proof"'));
  assert.ok(proof.indexOf('id="proof"') < proof.indexOf('id="calculator"'));
  for (const id of ['calculator', 'proof', 'try']) {
    const pattern = new RegExp(`<section id="${id}"[\\s\\S]*?</section>`);
    assert.equal(estimate.match(pattern)?.[0], proof.match(pattern)?.[0]);
  }
  assert.ok(estimate.includes('href="proof-first.html"'));
  assert.ok(proof.includes('href="index.html"'));
});
test('styles and scripts protect privacy and afford keyboard / motion support', () => {
  const css = read('assets/site.css'), js = read('assets/app.mjs');
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
  assert.doesNotMatch(css, /#[a-f\d]{3,8}\b|rgba?\(|gradient|box-shadow|text-shadow/i);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|location\.|URLSearchParams|navigator.share/);
  assert.match(read('robots.txt'), /User-agent: \*\s+Disallow: \//);
});
