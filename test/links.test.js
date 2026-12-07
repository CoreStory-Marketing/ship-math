const { browserTransport } = require('./helpers/browser-transport');

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.join(__dirname, '..');
const PAGES_DIR = path.join(ROOT_DIR, 'src', 'pages');
const DOCKERFILE = path.join(ROOT_DIR, 'Dockerfile');
const ANALYTICS_PATH = path.join(PAGES_DIR, 'analytics.js');
const ANALYTICS_CONFIG_PATH = path.join(PAGES_DIR, 'analytics-config.js');
const STUB_KEY = 'phc_' + 'S'.repeat(40);
const analyticsConfigModule = require(ANALYTICS_CONFIG_PATH);
const CONSENT_PATH = path.join(PAGES_DIR, 'analytics-consent.js');
const SECURITY_HEADERS = [
  'X-Content-Type-Options "nosniff" always',
  'X-Frame-Options "DENY" always',
  'Referrer-Policy "strict-origin-when-cross-origin" always',
  'Content-Security-Policy "default-src',
  'Strict-Transport-Security "max-age=31536000" always'
];
const SITE_CONFIG = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'src', 'site.config.json'), 'utf8')
);
const ORIGIN = SITE_CONFIG.site.canonicalOrigin; // https://ship-math.corestory.ai
const CTA_URL = 'https://corestory.ai/talk-to-an-expert';
const CANONICAL_LOGO = 'assets/CoreStory-Logo-Rev-Gold-RGB.svg';
const CANONICAL_LOGO_PATH = path.join(PAGES_DIR, CANONICAL_LOGO);
const CANONICAL_LOGO_SHA256 = '914eeba99bf325ac27773a0b86cf7c02e3c29da12bc30f71de9f13a996f9e8b1';

const PAGES = ['explainer.html', 'calculator.html'];

function read(page) {
  return fs.readFileSync(path.join(PAGES_DIR, page), 'utf8');
}

function extractRefs(html) {
  const refs = [];
  const re = /(?:href|src|content)\s*=\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const v = m[1];
    if (/^(https?:)?\/\//.test(v) || v.startsWith('/') || /\.(html|js|css|png|svg|ico|webp|jpg)$/.test(v)) {
      refs.push(v);
    }
  }
  return refs;
}

function toLocalPath(ref) {
  let p = ref;
  if (p.startsWith(ORIGIN + '/')) p = p.slice(ORIGIN.length); // canonical self-URL
  else if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('//')) return null; // external scheme
  p = p.split(/[?]/)[0].split(/#/)[0];
  if (p === '' || p === '/') p = SITE_CONFIG.pages.explainer.source.replace(/^pages\//, '');
  for (const page of Object.values(SITE_CONFIG.pages)) {
    if (p === page.publicPath || p + '/' === page.publicPath) {
      return page.source.replace(/^pages\//, '');
    }
  }
  return p.replace(/^\//, '');
}

for (const page of PAGES) {
  test(`${page}: every internal reference resolves to a real file`, () => {
    const html = read(page);
    const missing = [];
    for (const ref of extractRefs(html)) {
      const local = toLocalPath(ref);
      if (local === null) continue;
      if (!fs.existsSync(path.join(PAGES_DIR, local))) missing.push(`${ref} -> ${local}`);
    }
    assert.deepEqual(missing, [], `dead internal references in ${page}`);
  });

  test(`${page}: external URLs are well-formed https`, () => {
    const html = read(page);
    const bad = [];
    for (const ref of extractRefs(html)) {
      if (/^http:\/\//.test(ref)) bad.push(ref); // no cleartext external links
      if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.)/.test(ref)) bad.push(ref); // no lab/internal leakage
    }
    assert.deepEqual(bad, [], `non-https or internal URLs leaked into ${page}`);
  });

  test(`${page}: the talk-to-an-expert CTA is present and exact`, () => {
    const html = read(page);
    assert.ok(
      html.includes(`href="${CTA_URL}"`),
      `${page} must link the conversion CTA ${CTA_URL}`
    );
  });
}

test('calculator.html loads calc-math.js before the inline compute script', () => {
  const html = read('calculator.html');
  const src = html.indexOf('src="calc-math.js"');
  const inline = html.indexOf('ShipMathCalc.compute');
  assert.ok(src !== -1, 'calculator.html must include calc-math.js');
  assert.ok(inline !== -1, 'calculator.html must call ShipMathCalc.compute');
  assert.ok(src < inline, 'calc-math.js must load before the inline script uses it');
});

test('both page headers use the local canonical CoreStory reverse-gold wordmark', () => {
  assert.ok(fs.existsSync(CANONICAL_LOGO_PATH), 'the canonical logo must be versioned locally');
  const logo = fs.readFileSync(CANONICAL_LOGO_PATH, 'utf8');
  const crypto = require('node:crypto');
  assert.equal(
    crypto.createHash('sha256').update(logo).digest('hex'),
    CANONICAL_LOGO_SHA256,
    'the local asset must remain byte-identical to the downloaded canonical SVG'
  );
  assert.match(logo, /<svg\b/);
  assert.match(logo, /viewBox="0 0 295\.6 103\.56"/);
  assert.match(logo, /#ffd83a/i);

  for (const page of PAGES) {
    const html = read(page);
    assert.match(
      html,
      /<a class="brand-link" href="https:\/\/corestory\.ai\/" aria-label="CoreStory home"[^>]*>\s*<img src="assets\/CoreStory-Logo-Rev-Gold-RGB\.svg" alt="CoreStory">\s*<\/a>/,
      `${page} must use the accessible local canonical logo link`
    );
    assert.doesNotMatch(html, /class="glyph"|\.glyph(?:\b|::)/, `${page} must not restore the fake glyph`);
    assert.doesNotMatch(html, /Core<b>Story<\/b>/, `${page} must not rebuild the wordmark from text`);
  }
});

test('both pages defer analytics until the consent controller authorizes it', () => {
  for (const page of PAGES) {
    const html = read(page);
    if (page === 'calculator.html') {
      assert.ok(html.includes('src="analytics-consent.js"></script>'), 'calculator needs the inert proxy before inline telemetry captures it');
      assert.ok(html.indexOf('src="analytics-consent.js"') < html.indexOf('var analytics = window.ShipMathAnalytics'));
    } else assert.ok(html.includes('src="analytics-consent.js" defer'));
    assert.match(read('analytics-consent.js'), /DOMContentLoaded/, 'consent UI initialization still waits for markup');
    assert.ok(!html.includes('src="analytics.js"'), `${page} must not eagerly load analytics.js`);
    assert.ok(html.includes('data-analytics-consent'), `${page} must expose accessible analytics choices`);
    assert.ok(html.includes('Accept analytics'), `${page} must offer explicit acceptance`);
    assert.ok(html.includes('Reject'), `${page} must offer explicit rejection`);
    assert.ok(html.includes('Privacy choices'), `${page} must expose a persistent withdrawal control`);
    assert.ok(html.includes('https://corestory.ai/privacy-policy'), `${page} must link the privacy policy`);
  }
});

test('consent controller loads PostHog only after acceptance and supports withdrawal', () => {
  const source = fs.readFileSync(CONSENT_PATH, 'utf8');
  const storage = new Map([
    ['ph_legacy_posthog', 'legacy-id'],
    ['__ph_opt_in_out_legacy', '1']
  ]);
  const sessionStorage = new Map([
    ['ph_legacy_posthog_primary_window_exists', 'true'],
    ['ph_after_accept_posthog_primary_window_exists', 'true']
  ]);
  const listeners = {};
  let domReady = false;
  const nodes = {
    banner: { hidden: true },
    manage: { hidden: false },
    accept: {},
    reject: {}
  };
  for (const [name, node] of Object.entries(nodes)) {
    node.addEventListener = (type, fn) => { listeners[`${name}:${type}`] = fn; };
    node.focus = () => { node.focused = true; };
  }
  const scripts = [];
  const document = {
    cookie: '',
    querySelector: (selector) => domReady ? ({
      '[data-analytics-consent]': nodes.banner,
      '[data-consent-accept]': nodes.accept,
      '[data-consent-reject]': nodes.reject,
      '[data-consent-manage]': nodes.manage
    })[selector] || null : null,
    createElement: () => ({ set src(value) { this._src = value; }, get src() { return this._src; } }),
    head: { appendChild: (node) => scripts.push(node) },
    addEventListener: (type, fn) => { listeners[type] = fn; }
  };
  const window = {
    localStorage: {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
      key: (index) => Array.from(storage.keys())[index] || null,
      get length() { return storage.size; }
    },
    sessionStorage: {
      getItem: (key) => sessionStorage.has(key) ? sessionStorage.get(key) : null,
      setItem: (key, value) => sessionStorage.set(key, value),
      removeItem: (key) => sessionStorage.delete(key),
      key: (index) => Array.from(sessionStorage.keys())[index] || null,
      get length() { return sessionStorage.size; }
    }
  };

  window.addEventListener = () => {};
  vm.runInNewContext(source, { ...browserTransport(window), window, document });
  assert.equal(scripts.length, 0, 'head execution must not load analytics before the page UI exists');
  domReady = true;
  listeners['DOMContentLoaded']();
  assert.equal(scripts.length, 0, 'analytics must not load before a choice');
  assert.equal(storage.has('ph_legacy_posthog'), false, 'pre-consent PostHog local persistence must be purged');
  assert.equal(sessionStorage.has('ph_legacy_posthog_primary_window_exists'), false, 'pre-consent PostHog session persistence must be purged');
  assert.equal(nodes.banner.hidden, false, 'banner must be visible before a choice');

  listeners['reject:click']();
  assert.equal(storage.get('ship_math_analytics_consent'), 'rejected');
  assert.equal(scripts.length, 0, 'rejection must keep analytics unloaded');
  assert.equal(nodes.banner.hidden, true);

  listeners['manage:click']();
  assert.equal(nodes.banner.hidden, false, 'privacy choices must reopen the banner');
  assert.equal(nodes.accept.focused, true, 'reopened choices must receive keyboard focus');

  listeners['accept:click']();
  assert.equal(storage.get('ship_math_analytics_consent'), 'accepted');
  assert.equal(scripts.length, 1, 'acceptance must load analytics once');
  assert.equal(scripts[0].src, 'analytics.js');
  window.__SHIP_MATH_RESUME_ANALYTICS__ = () => {};
  scripts[0].onload();
  listeners['accept:click']();
  assert.equal(scripts.length, 1, 'repeated acceptance must not duplicate the SDK loader');

  const captures = [];
  const loadedAdapter = { capture: (...args) => captures.push(args) };
  window.ShipMathAnalytics = loadedAdapter;
  window.__SHIP_MATH_RESUME_ANALYTICS__ = () => { window.ShipMathAnalytics = loadedAdapter; };
  window.posthog = { __loaded: true, opt_out_capturing: () => { window.posthog.optedOut = true; } };
  storage.set('ph_after_accept_posthog', 'persisted');
  sessionStorage.set('ph_after_accept_posthog_primary_window_exists', 'true');
  listeners['manage:click']();
  listeners['reject:click']();
  assert.equal(storage.get('ship_math_analytics_consent'), 'rejected');
  assert.equal(storage.has('ph_after_accept_posthog'), false, 'withdrawal must purge PostHog local persistence');
  assert.equal(sessionStorage.has('ph_after_accept_posthog_primary_window_exists'), false, 'withdrawal must purge PostHog session persistence');
  assert.equal(window.posthog.optedOut, true, 'withdrawal must opt the loaded SDK out');
  window.ShipMathAnalytics.capture('shipmath.landing');
  assert.equal(captures.length, 0, 'future capture must be inert after withdrawal');
  assert.equal(sessionStorage.has('ph_after_accept_posthog_primary_window_exists'), false, 'withdrawal must leave no primary-window lease');
  listeners['manage:click']();
  listeners['accept:click']();
  window.ShipMathAnalytics.capture('shipmath.landing');
  assert.equal(captures.length, 1, 'same-page re-consent must restore the loaded analytics adapter');
});

test('re-consent reloads analytics when withdrawal beats adapter execution', () => {
  const source = fs.readFileSync(CONSENT_PATH, 'utf8');
  const storage = new Map();
  const listeners = {};
  const scripts = [];
  const nodes = { banner: { hidden: true }, manage: {}, accept: {}, reject: {} };
  for (const [name, node] of Object.entries(nodes)) {
    node.addEventListener = (type, fn) => { listeners[`${name}:${type}`] = fn; };
    node.focus = () => {};
  }
  const document = {
    cookie: '',
    querySelector: selector => ({
      '[data-analytics-consent]': nodes.banner,
      '[data-consent-accept]': nodes.accept,
      '[data-consent-reject]': nodes.reject,
      '[data-consent-manage]': nodes.manage
    })[selector] || null,
    createElement: () => ({ parentNode: null }),
    head: {
      appendChild: node => { node.parentNode = document.head; scripts.push(node); },
      removeChild: node => { node.parentNode = null; }
    },
    addEventListener: () => {}
  };
  const window = {
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
      key: index => Array.from(storage.keys())[index] || null,
      get length() { return storage.size; }
    },
    sessionStorage: { length: 0, key: () => null, removeItem: () => {} }
  };

  window.addEventListener = () => {};
  vm.runInNewContext(source, { ...browserTransport(window), window, document });
  listeners['accept:click']();
  assert.equal(scripts.length, 1);
  listeners['reject:click']();
  assert.equal(scripts[0].parentNode, null, 'withdrawal must detach pending analytics.js');
  listeners['accept:click']();
  assert.equal(scripts.length, 2, 're-consent must create a fresh adapter load');
  assert.ok(scripts[1].parentNode, 'fresh adapter script must be attached');
});

test('re-consent restarts a canceled pending PostHog SDK bootstrap', () => {
  const consentSource = fs.readFileSync(CONSENT_PATH, 'utf8');
  const adapterSource = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const storage = new Map();
  const listeners = {};
  const adapterScripts = [];
  const sdkScripts = [];
  const nodes = { banner: { hidden: true }, manage: {}, accept: {}, reject: {} };
  for (const [name, node] of Object.entries(nodes)) {
    node.addEventListener = (type, fn) => { listeners[`${name}:${type}`] = fn; };
    node.focus = () => {};
  }
  const head = {
    appendChild: node => { node.parentNode = head; adapterScripts.push(node); },
    removeChild: node => { node.parentNode = null; }
  };
  const sdkParent = {
    insertBefore: node => { node.parentNode = sdkParent; sdkScripts.push(node); },
    removeChild: node => { node.parentNode = null; }
  };
  const postHogScripts = () => sdkScripts.filter(node => String(node.src).includes('posthog'));
  const document = {
    cookie: '', referrer: '', head,
    querySelector: selector => ({
      '[data-analytics-consent]': nodes.banner,
      '[data-consent-accept]': nodes.accept,
      '[data-consent-reject]': nodes.reject,
      '[data-consent-manage]': nodes.manage
    })[selector] || null,
    createElement: () => ({ parentNode: null }),
    getElementsByTagName: () => [{ parentNode: sdkParent }],
    addEventListener: () => {}
  };
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    location: { search: '', pathname: '/' },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
      key: index => Array.from(storage.keys())[index] || null,
      get length() { return storage.size; }
    },
    sessionStorage: { length: 0, key: () => null, removeItem: () => {} }
  };
  const context = { ...browserTransport(window), window, document, URLSearchParams, URL, Object, Array };

  window.addEventListener = () => {};
  vm.runInNewContext(consentSource, context);
  listeners['accept:click']();
  vm.runInNewContext(adapterSource, context);
  assert.equal(postHogScripts().length, 1);
  listeners['reject:click']();
  assert.equal(postHogScripts()[0].parentNode, null, 'withdrawal must detach pending PostHog SDK');
  listeners['accept:click']();
  vm.runInNewContext(adapterSource, context);
  assert.equal(postHogScripts().length, 2, 're-consent must bootstrap a fresh PostHog SDK load');
  assert.ok(postHogScripts()[1].parentNode, 'fresh PostHog SDK script must be attached');
  assert.equal(window.posthog._i.length, 1, 'fresh SDK initialization must be queued');
});

test('calculator.html retains direct-file assets and maps them at canonical /calculator/', () => {
  const html = read('calculator.html');
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');
  const smoke = fs.readFileSync(path.join(ROOT_DIR, 'scripts/verify-pages.mjs'), 'utf8');
  const refs = [
    ['assets/favicon.svg', '/calculator/assets/favicon.svg', '/assets/favicon.svg'],
    ['assets/CoreStory-Logo-Rev-Gold-RGB.svg', '/calculator/assets/CoreStory-Logo-Rev-Gold-RGB.svg', '/assets/CoreStory-Logo-Rev-Gold-RGB.svg'],
    ['analytics-consent.js', '/calculator/analytics-consent.js', '/analytics-consent.js'],
    ['calc-math.js', '/calculator/calc-math.js', '/calc-math.js']
  ];
  for (const [ref, alias, target] of refs) {
    assert.ok(
      html.includes(`"${ref}"`),
      `calculator.html must keep ${ref} working for direct-file preview`
    );
    assert.ok(dockerfile.includes(`location = ${alias} {`), `${alias} must be mapped in nginx`);
    assert.ok(dockerfile.includes(`try_files ${target} =404;`), `${alias} must resolve ${target}`);
  }
  assert.ok(smoke.includes('...aliases'), 'route smoke must exercise canonical asset aliases');
  assert.ok(smoke.includes("c.file?.endsWith('.svg')"), 'route smoke must check SVG content type');
});

test('nginx protects static locations despite add_header inheritance rules', () => {
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');
  for (const location of ['location /assets/ {', 'location / {']) {
    const start = dockerfile.indexOf(location);
    const end = dockerfile.indexOf('\n    }', start) + '\n    }'.length;
    assert.ok(start !== -1 && end > start, `${location} must exist`);
    const block = dockerfile.slice(start, end);
    for (const header of SECURITY_HEADERS) {
      assert.ok(block.includes(header), `${location} must retain ${header}`);
    }
  }
});

test('robots and sitemap publish the canonical public pages', () => {
  const robots = fs.readFileSync(path.join(PAGES_DIR, 'robots.txt'), 'utf8');
  const sitemap = fs.readFileSync(path.join(PAGES_DIR, 'sitemap.xml'), 'utf8');
  assert.match(robots, /Sitemap: https:\/\/ship-math\.corestory\.ai\/sitemap\.xml/);
  assert.match(sitemap, /https:\/\/ship-math\.corestory\.ai\//);
  assert.match(sitemap, /https:\/\/ship-math\.corestory\.ai\/calculator\//);
});



test('analytics adapter refuses to initialize after consent was withdrawn during async load', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const queued = [];
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    location: { search: '', pathname: '/' },
    localStorage: { getItem: () => 'rejected' },
    posthog: [],
    sessionStorage: { removeItem: () => {} },
    setTimeout: () => 1,
    addEventListener: () => {},
    removeEventListener: () => {},
    ShipMathAnalytics: { capture: (...args) => queued.push(args) }
  };
  const document = {
    referrer: '',
    addEventListener: () => {},
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }],
    createElement: () => ({})
  };
  const inert = window.ShipMathAnalytics;
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URLSearchParams, URL });
  assert.equal(window.ShipMathAnalytics, inert, 'rejected async load must not replace the inert proxy');
  assert.equal(window.posthog.length, 0, 'rejected async load must not initialize or queue capture');
  assert.equal(queued.length, 0);
});

test('withdrawal cancels a pending SDK load and drains queued init and capture', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  let consent = 'accepted';
  const inserted = [];
  let removed = null;
  const parentNode = {
    insertBefore: node => { inserted.push(node); node.parentNode = parentNode; },
    removeChild: node => { removed = node; node.parentNode = null; }
  };
  const postHogScript = () => inserted.find(node => String(node.src).includes('posthog'));
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    location: { search: '', pathname: '/' },
    localStorage: { getItem: () => consent },
    posthog: []
  };
  const document = {
    referrer: '',
    addEventListener: () => {},
    getElementsByTagName: () => [{ parentNode }],
    createElement: () => ({})
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URLSearchParams, URL, Object, Array });
  assert.ok(postHogScript(), 'accepted adapter execution must begin the async SDK load');
  assert.equal(window.posthog._i.length, 1, 'SDK init must be queued while the script is pending');
  assert.ok(window.posthog.length > 0, 'landing capture must be queued while the script is pending');
  const canceledStub = window.posthog;

  consent = 'rejected';
  window.__SHIP_MATH_CANCEL_ANALYTICS_LOAD__();
  assert.equal(removed, postHogScript(), 'pending SDK element must be detached');
  assert.equal(canceledStub._i.length, 0, 'withdrawal must drain queued initialization');
  assert.equal(canceledStub.length, 0, 'withdrawal must drain queued captures');
  assert.notEqual(window.posthog, canceledStub, 'canceled bootstrap must be replaced so re-consent can initialize again');
});

test('analytics adapter prevents the PostHog primary-window lease without polling', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const scheduled = [];
  let options;
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    location: { search: '', pathname: '/' },
    localStorage: { getItem: () => 'accepted' },
    posthog: { __SV: true, init: (_key, value) => { options = value; }, capture: () => {} },
    setTimeout: (fn, delay) => { scheduled.push({ fn, delay }); return scheduled.length; },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const document = {
    referrer: '',
    addEventListener: () => {},
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }],
    createElement: () => ({})
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URLSearchParams, URL });
  assert.equal(options.persistence, 'memory', 'memory persistence must disable SessionIdManager storage leases');
  assert.equal(scheduled.length, 0, 'lease prevention must not rely on delayed or infinite polling');
  assert.equal(window.__SHIP_MATH_PURGE_DELAY__, undefined);
});

test('analytics adapter rejects events outside its explicit contract', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const calls = [];
  const posthog = {
    __SV: true,
    init: (_key, options) => { posthog.options = options; },
    capture: (event, properties, options) => calls.push({ event, properties, options })
  };
  let consent = 'accepted';
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'test' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    posthog,
    localStorage: { getItem: () => consent },
    location: { search: '', pathname: '/test' }
  };
  const document = {
    referrer: '',
    addEventListener: () => {},
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }]
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URL, URLSearchParams, Object });
  assert.equal(typeof posthog.options.before_send, 'function');
  assert.equal(posthog.options.disable_session_recording, true);
  assert.equal(posthog.options.respect_dnt, true);
  assert.equal(posthog.options.capture_dead_clicks, false);
  assert.equal(posthog.options.capture_exceptions, false);
  assert.equal(posthog.options.capture_heatmaps, false);
  assert.equal(posthog.options.capture_performance, false);
  assert.equal(posthog.options.disable_surveys, true);
  assert.equal(posthog.options.disable_conversations, true);
  assert.equal(posthog.options.disable_product_tours, true);
  assert.equal(posthog.options.advanced_disable_flags, true);
  assert.equal(posthog.options.disable_external_dependency_loading, true);
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: '$autocapture' }), null);
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: 'toString' }), null);
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: 'constructor' }), null);
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: '__proto__' }), null);
  const accepted = posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(),
    event: 'shipmath.landing',
    properties: {
      token: 'sdk-token',
      distinct_id: 'anonymous-id',
      $process_person_profile: false,
      site_id: 'ship-math',
      page_id: 'test',
      secret_value: 'must-drop'
    },
    $set: { email: 'must-drop@example.test' },
    $set_once: { phone: 'must-drop' },
    $unset: ['address']
  });
  assert.equal(accepted.event, 'shipmath.landing');
  assert.equal(accepted.properties.secret_value, undefined);
  assert.equal(accepted.properties.token, 'sdk-token');
  assert.equal(accepted.properties.distinct_id, 'anonymous-id');
  assert.equal(accepted.properties.$process_person_profile, false);
  assert.equal(accepted.properties.site_id, 'ship-math');
  assert.equal(accepted.$set, undefined);
  assert.equal(accepted.$set_once, undefined);
  assert.equal(accepted.$unset, undefined);
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: 'shipmath.landing' }).event, 'shipmath.landing');
  assert.equal(calls[0].event, 'shipmath.landing');

  assert.equal(calls[1].event, 'content.opened');
  assert.equal(calls[1].properties.site, 'ship-math');
  assert.equal(calls[1].properties.content_id, 'ship-math/test');
  assert.equal(calls[1].properties.event_origin, 'entry');

  const sharedOpen = posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(),
    event: 'content.opened',
    properties: {
      token: 'sdk-token',
      site: 'ship-math',
      content_id: 'corestory/talk-to-an-expert',
      content_type: 'conversion',
      surface: 'cta',
      event_origin: 'link_click',
      secret_value: 'must-drop'
    }
  });
  assert.equal(sharedOpen.event, 'content.opened');
  assert.equal(sharedOpen.properties.site, 'ship-math');
  assert.equal(sharedOpen.properties.content_id, 'corestory/talk-to-an-expert');
  assert.equal(sharedOpen.properties.surface, 'cta');
  assert.equal(sharedOpen.properties.secret_value, undefined, 'the property allowlist still fails closed');

  const hop = posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(),
    event: 'external_source.opened',
    properties: { destination_host: 'corestory.ai', destination_type: 'corestory', leaked: 'must-drop' }
  });
  assert.equal(hop.properties.destination_host, 'corestory.ai');
  assert.equal(hop.properties.leaked, undefined);

  const callsBeforeWithdrawal = calls.length;
  consent = 'rejected';
  window.ShipMathAnalytics.capture('shipmath.landing');
  assert.equal(calls.length, callsBeforeWithdrawal, 'capture must be inert if consent changes after adapter initialization');
  assert.equal(posthog.options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event: 'shipmath.landing' }), null, 'send hook must fail closed after withdrawal');
});

test('analytics dictionary matches actual calculator emission timing', () => {
  const analyticsDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'analytics.md'), 'utf8');
  for (const document of [analyticsDoc]) {
    assert.match(document, /shipmath.calculator_input_changed[^\n]+(?:leading bucket|leading bucket plus final settled bucket)/i);
    assert.doesNotMatch(document, /shipmath.calculator_input_changed[^\n]+throttled/i);
  }
});

test('calculator wires bounded input telemetry without breaking direct-file preview', () => {
  const calculator = fs.readFileSync(path.join(PAGES_DIR, 'calculator.html'), 'utf8');
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');
  const helperScript = 'src="input-telemetry.js"';
  assert.ok(calculator.includes(helperScript), 'calculator must load its bounded telemetry helper');
  assert.ok(
    calculator.indexOf(helperScript) < calculator.indexOf('ShipMathCalc.compute'),
    'input telemetry helper must load before the inline calculator script'
  );
  assert.match(calculator, /INPUT_CHANGE_SETTLE_MS\s*=\s*400/);
  assert.match(calculator, /ShipMathInputTelemetry\.create/);
  assert.match(calculator, /inputTelemetry\.input\(id, bucket\)/);
  assert.doesNotMatch(calculator, /analytics\.capture\('shipmath.calculator_input_changed',\{control_id:id,value_bucket:bucket\}\);/);
  assert.ok(dockerfile.includes('location = /calculator/input-telemetry.js {'));
  assert.ok(dockerfile.includes('try_files /input-telemetry.js =404;'));
});

test('shared drill-through contract reports opens and outbound source hops', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const calls = [];
  const posthog = {
    __SV: true,
    init: (_key, options) => { posthog.options = options; },
    capture: (event, properties, options) => calls.push({ event, properties, options })
  };
  let listener = null;
  const surface = { dataset: { surface: 'cta' } };
  function anchor(href, dataset) {
    const node = {
      href,
      dataset,
      getAttribute: (name) => (name === 'href' ? href : null),
      matches: (selector) => selector === 'a[href*="/talk-to-an-expert"]' && href.includes('/talk-to-an-expert'),
      closest: (selector) => {
        if (selector === 'a[href]') return node;
        if (selector === '[data-surface]') return surface;
        return null;
      }
    };
    return node;
  }
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    posthog,
    localStorage: { getItem: () => 'accepted' },
    location: { search: '', pathname: '/', host: 'ship-math.corestory.ai', href: 'https://ship-math.corestory.ai/' }
  };
  const document = {
    referrer: 'https://www.linkedin.com/feed/',
    addEventListener: (name, handler) => { if (name === 'click') listener = handler; },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }]
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URL, URLSearchParams, Object });

  const named = (event) => calls.filter((call) => call.event === event);

  assert.equal(named('content.opened').length, 1);
  assert.equal(named('content.opened')[0].properties.event_origin, 'entry');
  assert.equal(named('content.opened')[0].properties.content_id, 'ship-math/explainer');
  assert.equal(named('content.opened')[0].properties.referrer_host, 'www.linkedin.com');

  assert.equal(typeof listener, 'function', 'the adapter must register a click listener');

  listener({ target: anchor('https://corestory.ai/talk-to-an-expert', {
    contentId: 'corestory/talk-to-an-expert', contentType: 'conversion', external: 'corestory', ctaLocation: 'explainer-final'
  }) });
  const open = named('content.opened')[1];
  assert.equal(open.properties.event_origin, 'link_click');
  assert.equal(open.properties.content_id, 'corestory/talk-to-an-expert');
  assert.equal(open.properties.surface, 'cta');
  assert.equal(open.options.transport, 'fetch', 'opens use abortable SDK fetch keepalive; real navigation is covered by the browser regression');
  assert.equal(named('external_source.opened').length, 1);
  assert.equal(named('external_source.opened')[0].properties.destination_host, 'corestory.ai');
  assert.equal(named('shipmath.talk_to_expert_clicked').length, 1, 'the legacy conversion event is preserved');

  listener({ target: anchor('https://ship-math.corestory.ai/calculator/', {
    contentId: 'ship-math/calculator', contentType: 'calculator'
  }) });
  assert.equal(named('content.opened').length, 3);
  assert.equal(named('external_source.opened').length, 1, 'internal navigation is not a source hop');

  listener({ target: anchor('https://ship-math.corestory.ai/', {}) });
  assert.equal(named('content.opened').length, 3, 'a same-page fragment jump reports nothing');
});

test('both pages annotate their outbound and cross-page links for the shared contract', () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<header class="site" data-surface="banner">/, `${page} must scope its banner`);
    assert.match(html, /<footer data-surface="footer">/, `${page} must scope its footer`);
    assert.match(
      html,
      /href="https:\/\/corestory\.ai\/talk-to-an-expert"[^>]*data-content-id="corestory\/talk-to-an-expert"/,
      `${page} conversion CTA must carry its content identity`
    );
    assert.match(
      html,
      /href="https:\/\/corestory\.ai\/privacy-policy"[^>]*data-external="corestory"/,
      `${page} privacy link must be marked outbound`
    );
  }
});

test('both pages and the CSP point at the self-hosted PostHog, never PostHog Cloud', () => {
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');
  const SELF_HOSTED = 'https://posthog.lab.corestory.ai';

  for (const page of PAGES) {
    const html = read(page);
    assert.ok(
      html.includes(`host:'${SELF_HOSTED}'`),
      `${page} must ingest to the self-hosted instance`
    );
    assert.doesNotMatch(html, /app\.posthog\.com|\.i\.posthog\.com/, `${page} must not reference PostHog Cloud`);
  }

  assert.ok(dockerfile.includes(`script-src 'self' 'unsafe-inline' ${SELF_HOSTED} https://www.googletagmanager.com;`));
  assert.ok(dockerfile.includes(
    `connect-src 'self' ${SELF_HOSTED} https://*.google-analytics.com https://*.analytics.google.com`
    + ' https://www.googletagmanager.com https://*.g.doubleclick.net https://*.google.com;'
  ));
  assert.ok(dockerfile.includes(
    "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com"
    + ' https://*.g.doubleclick.net https://*.google.com;'
  ));
  assert.doesNotMatch(dockerfile, /app\.posthog\.com|\*\.i\.posthog\.com/, 'CSP must not still allow PostHog Cloud');
});

test('analytics routing fails closed on anything it cannot recognize', () => {
  const config = analyticsConfigModule;
  const valid = STUB_KEY;

  assert.equal(config.APPROVED_HOST, 'https://posthog.lab.corestory.ai');
  assert.equal(config.resolve({ key: valid, host: config.APPROVED_HOST, pageId: 'explainer' }).enabled, true);

  const refusals = [
    [undefined, 'no_config_block'],
    [{}, 'missing_key'],
    [{ key: config.KEY_PLACEHOLDER, host: config.APPROVED_HOST, pageId: 'x' }, 'unsubstituted_key'],
    [{ key: 'public', host: config.APPROVED_HOST, pageId: 'x' }, 'malformed_key'],
    [{ key: valid, host: '', pageId: 'x' }, 'missing_host'],
    [{ key: valid, host: 'https://app.posthog.com', pageId: 'x' }, 'unapproved_host'],
    [{ key: valid, host: 'https://us.i.posthog.com', pageId: 'x' }, 'unapproved_host'],
    [{ key: valid, host: 'https://posthog.lab.corestory.ai.evil.test', pageId: 'x' }, 'unapproved_host'],
    [{ key: valid, host: config.APPROVED_HOST, pageId: '' }, 'missing_page_id']
  ];
  for (const [input, reason] of refusals) {
    const resolved = config.resolve(input);
    assert.equal(resolved.enabled, false, `must refuse: ${reason}`);
    assert.equal(resolved.reason, reason);
  }
});

test('the adapter refuses to route without the resolver', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const calls = [];
  const posthog = { __SV: true, init: () => {}, capture: (event) => calls.push(event) };
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    posthog,
    localStorage: { getItem: () => 'accepted' },
    location: { search: '', pathname: '/', host: 'ship-math.corestory.ai', href: 'https://ship-math.corestory.ai/' }
  };
  const document = { referrer: '', addEventListener: () => {}, createElement: () => ({}), getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }] };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URL, URLSearchParams, Object });
  assert.equal(calls.length, 0, 'no events may be sent without a routing decision');
  assert.equal(window.ShipMathAnalytics, undefined, 'the adapter must not expose itself');
});

test('an unsubstituted build placeholder disables analytics instead of reporting', () => {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const calls = [];
  const infos = [];
  const posthog = { __SV: true, init: () => {}, capture: (event) => calls.push(event) };
  const window = {
    SHIP_MATH_ANALYTICS: { key: analyticsConfigModule.KEY_PLACEHOLDER, host: analyticsConfigModule.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    posthog,
    console: { info: (message) => infos.push(message) },
    localStorage: { getItem: () => 'accepted' },
    location: { search: '', pathname: '/', host: 'ship-math.corestory.ai', href: 'https://ship-math.corestory.ai/' }
  };
  const document = { referrer: '', addEventListener: () => {}, createElement: () => ({}), getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }] };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URL, URLSearchParams, Object });
  assert.equal(calls.length, 0);
  assert.ok(infos.some((message) => message.includes('unsubstituted_key')), 'the reason must be surfaced');
});

test('the project key is injected at build time, never committed', () => {
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');
  const placeholder = analyticsConfigModule.KEY_PLACEHOLDER;

  for (const page of PAGES) {
    const html = read(page);
    assert.ok(html.includes(`key:'${placeholder}'`), `${page} must commit the placeholder, not a token`);
    assert.ok(
      html.indexOf('analytics-config.js') < html.indexOf('analytics-consent.js'),
      `${page} must load the resolver before the consent controller`
    );
  }

  assert.match(dockerfile, /ARG SHIP_MATH_POSTHOG_KEY/);
  assert.ok(dockerfile.includes(`s|${placeholder}|$SHIP_MATH_POSTHOG_KEY|g`), 'the image must substitute the placeholder');
  assert.ok(
    dockerfile.includes("! grep -q 'phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY' /usr/share/nginx/html/*.html"),
    'the substitution check must be scoped to *.html, not recursive'
  );
  assert.doesNotMatch(dockerfile, /grep -rq 'phc_REPLACE/, 'a recursive check would always fail on the resolver constant');
  assert.ok(dockerfile.includes('location = /calculator/analytics-config.js {'));
  assert.ok(dockerfile.includes('try_files /analytics-config.js =404;'));
});

function runAdapter(pageId, referrer) {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const calls = [];
  let listener = null;
  const posthog = {
    __SV: true,
    init: (_key, options) => { posthog.options = options; },
    capture: (event, properties, options) => calls.push({ event, properties, options })
  };
  const window = {
    SHIP_MATH_ANALYTICS: { key: STUB_KEY, host: analyticsConfigModule.APPROVED_HOST, pageId },
    ShipMathAnalyticsConfig: analyticsConfigModule,
    posthog,
    localStorage: { getItem: () => 'accepted' },
    location: { search: '', pathname: '/', host: 'ship-math.corestory.ai', href: 'https://ship-math.corestory.ai/' }
  };
  const document = {
    referrer,
    addEventListener: (name, handler) => { if (name === 'click') listener = handler; },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }]
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URL, URLSearchParams, Object });
  return {
    calls,
    posthog,
    named: (event) => calls.filter((call) => call.event === event),
    click: (href, dataset) => {
      const node = {
        href,
        dataset: dataset || {},
        getAttribute: (name) => (name === 'href' ? href : null),
        matches: (selector) => selector === 'a[href*="/talk-to-an-expert"]' && href.includes('/talk-to-an-expert'),
        closest: (selector) => (selector === 'a[href]' ? node : null)
      };
      listener({ target: node });
    }
  };
}

test('shipmath.landing reports every page open with its landing type', () => {
  for (const pageId of ['explainer', 'calculator']) {
    const page = runAdapter(pageId, 'https://www.linkedin.com/feed/');
    const landing = page.named('shipmath.landing');
    assert.equal(landing.length, 1, `${pageId} must report a landing`);
    assert.equal(landing[0].properties.landing_type, pageId);
    assert.equal(landing[0].properties.site, 'ship-math');
  }

  const internal = runAdapter('calculator', 'https://ship-math.corestory.ai/');
  assert.equal(internal.named('shipmath.landing').length, 1);
  assert.equal(internal.named('content.opened').length, 0);
});

test('shipmath.talk_to_expert_clicked reports the conversion CTA exactly once', () => {
  const page = runAdapter('explainer', 'https://www.linkedin.com/feed/');
  page.click('https://corestory.ai/talk-to-an-expert', { ctaLocation: 'explainer-final' });

  const cta = page.named('shipmath.talk_to_expert_clicked');
  assert.equal(cta.length, 1, 'one conversion event per click, not one per taxonomy');
  assert.equal(cta[0].properties.cta_location, 'explainer-final');
  assert.equal(cta[0].options.transport, 'fetch', 'CTA uses abortable SDK fetch keepalive');

  const other = runAdapter('explainer', 'https://www.linkedin.com/feed/');
  other.click('https://corestory.ai/privacy-policy', { external: 'corestory' });
  assert.equal(other.named('shipmath.talk_to_expert_clicked').length, 0);
});

test('the site-native events pass the allowlist and still drop unlisted properties', () => {
  const { posthog } = runAdapter('calculator', '');
  const send = posthog.options.before_send;

  const landing = send({ uuid: require("node:crypto").randomUUID(), event: 'shipmath.landing', properties: { token: 't', site: 'ship-math', landing_type: 'calculator', leaked: 'must-drop' } });
  assert.equal(landing.event, 'shipmath.landing');
  assert.equal(landing.properties.site, 'ship-math');
  assert.equal(landing.properties.landing_type, 'calculator');
  assert.equal(landing.properties.leaked, undefined);

  const cta = send({ uuid: require("node:crypto").randomUUID(), event: 'shipmath.talk_to_expert_clicked', properties: { cta_location: 'explainer-final', destination: 'https://corestory.ai/talk-to-an-expert', leaked: 'must-drop' } });
  assert.equal(cta.properties.cta_location, 'explainer-final');
  assert.equal(cta.properties.leaked, undefined);

  const adjusted = send({ uuid: require("node:crypto").randomUUID(), event: 'shipmath.calculator_input_changed', properties: { control_id: 'rate', value_bucket: '76-125', raw_value: 137, leaked: 'must-drop' } });
  assert.equal(adjusted.properties.control_id, 'rate');
  assert.equal(adjusted.properties.value_bucket, '76-125');
  assert.equal(adjusted.properties.raw_value, undefined, 'raw entered numbers must never leave the browser');
  assert.equal(adjusted.properties.leaked, undefined);

  for (const retired of ['shipmath.calculator_visited', 'shipmath.cta_clicked', 'shipmath.calculator_adjusted']) {
    assert.equal(send({ uuid: require("node:crypto").randomUUID(), event: retired, properties: {} }), null, `${retired} was retired as a duplicate`);
  }
});

test('the calculator has one bucketing path, inside the telemetry callback', () => {
  const calculator = fs.readFileSync(path.join(PAGES_DIR, 'calculator.html'), 'utf8');
  const emissions = calculator.match(/analytics\.capture\('shipmath\.calculator_input_changed'/g) || [];
  assert.equal(emissions.length, 1);

  const callbackStart = calculator.indexOf('capture: function(controlId, valueBucket)');
  const handlerStart = calculator.indexOf("addEventListener('input'");
  assert.ok(callbackStart > -1 && handlerStart > callbackStart, 'telemetry callback precedes the input handler');
  const emissionAt = calculator.indexOf("analytics.capture('shipmath.calculator_input_changed'");
  assert.ok(emissionAt > callbackStart && emissionAt < handlerStart, 'must be emitted from the shared telemetry callback');
});

test('no legacy ship_math_* event name survives anywhere', () => {
  const roots = ['src', 'test', 'docs'];
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!/\.(js|html|md|json|py|sh)$/.test(entry.name)) continue;
      const text = fs.readFileSync(full, 'utf8');
      for (const line of text.split('\n')) {
        if (/ship_math_(?!analytics_consent)[a-z]/.test(line)) {
          offenders.push(`${full}: ${line.trim().slice(0, 80)}`);
        }
      }
    }
  };
  for (const root of roots) walk(path.join(ROOT_DIR, root));
  assert.deepEqual(offenders, []);
});