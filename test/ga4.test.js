const { browserTransport } = require('./helpers/browser-transport');

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.join(__dirname, '..');
const PAGES_DIR = path.join(ROOT_DIR, 'src', 'pages');
const ANALYTICS_PATH = path.join(PAGES_DIR, 'analytics.js');
const analyticsConfigModule = require(path.join(PAGES_DIR, 'analytics-config.js'));

const STUB_KEY = 'phc_' + 'S'.repeat(40);
const GTAG_HOST = 'https://www.googletagmanager.com/gtag/js';

function run({ consent = 'accepted', pageId = 'calculator', posthogKey = STUB_KEY, doNotTrack } = {}) {
  const source = fs.readFileSync(ANALYTICS_PATH, 'utf8');
  const inserted = [];
  const removed = [];
  const parentNode = {
    insertBefore: node => { inserted.push(node); node.parentNode = parentNode; },
    removeChild: node => { removed.push(node); node.parentNode = null; }
  };
  const postHogCaptures = [];
  const window = {
    SHIP_MATH_ANALYTICS: { key: posthogKey, host: analyticsConfigModule.APPROVED_HOST, pageId },
    ShipMathAnalyticsConfig: { ...analyticsConfigModule, resolveGa4: () => ({ enabled: true, measurementId: analyticsConfigModule.GA4_MEASUREMENT_ID }) },
    location: {
      search: '',
      pathname: '/calculator/',
      href: 'https://ship-math.corestory.ai/calculator/',
      host: 'ship-math.corestory.ai'
    },
    navigator: { doNotTrack },
    localStorage: { getItem: () => consent },
    posthog: { __SV: true, init: () => {}, capture: (event, props) => postHogCaptures.push({ event, props }) },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const document = {
    referrer: '',
    title: 'Ship Math Calculator',
    addEventListener: () => {},
    getElementsByTagName: () => [{ parentNode }],
    createElement: () => ({})
  };
  vm.runInNewContext(source, { ...browserTransport(window), window, document, URLSearchParams, URL, Object, Array });

  const dataLayer = Array.from(window.dataLayer || [], args => Array.prototype.slice.call(args));
  return {
    window,
    postHogCaptures,
    gtagScripts: () => inserted.filter(node => String(node.src).startsWith(GTAG_HOST)),
    removed,
    dataLayer,
    ga4Events: dataLayer.filter(entry => entry[0] === 'event').map(entry => ({ event: entry[1], props: entry[2] })),
    configCall: dataLayer.find(entry => entry[0] === 'config'),
    consentCall: dataLayer.find(entry => entry[0] === 'consent' && entry[1] === 'default')
  };
}

test('the disabled resolver preserves the intended shared measurement id', () => {
  assert.equal(analyticsConfigModule.resolveGa4().enabled, false);
  assert.equal(analyticsConfigModule.resolveGa4().reason, 'enhanced_measurement_unverified');
  assert.equal(analyticsConfigModule.GA4_MEASUREMENT_ID, 'G-HZ5QPD3M31');
});

test('an unsubstituted PostHog key does not disable independent GA4 delivery', () => {
  const page = run({ posthogKey: analyticsConfigModule.KEY_PLACEHOLDER });
  assert.equal(page.gtagScripts().length, 1, 'gtag must load even when PostHog is misconfigured');
  assert.deepEqual(page.ga4Events.map(e => e.event), ['page_view']);
  assert.equal(page.postHogCaptures.length, 0, 'the invalid PostHog route must remain disabled');
});

test('DNT=1 suppresses Google SDK and all GA4 commands despite accepted consent', () => {
  for (const posthogKey of [STUB_KEY, analyticsConfigModule.KEY_PLACEHOLDER, '']) {
    const page = run({ doNotTrack: '1', posthogKey });
    assert.equal(page.gtagScripts().length, 0, 'DNT must prevent the Google SDK request');
    assert.equal(page.ga4Events.length, 0, 'DNT must prevent page_view');
    assert.equal(page.dataLayer.length, 0, 'DNT must not queue Google commands');
  }
});

test('absent or disabled DNT preserves independent consented GA4', () => {
  for (const doNotTrack of [undefined, null, '0', 'unspecified']) {
    const page = run({ doNotTrack, posthogKey: '' });
    assert.equal(page.gtagScripts().length, 1);
    assert.deepEqual(page.ga4Events.map(e => e.event), ['page_view']);
    assert.equal(page.postHogCaptures.length, 0);
  }
});

test('accepted consent loads gtag and sends exactly one page_view', () => {
  const page = run();
  assert.equal(page.gtagScripts().length, 1, 'gtag loader must be inserted once');
  assert.ok(
    page.gtagScripts()[0].src.includes('G-HZ5QPD3M31'),
    'gtag must be loaded for the shared measurement id'
  );
  assert.deepEqual(page.ga4Events.map(e => e.event), ['page_view']);
});

test('the page_view carries page identity and the built-in content group', () => {
  const page = run({ pageId: 'calculator' });
  const view = page.ga4Events[0].props;
  assert.equal(view.site, 'ship-math');
  assert.equal(view.page_id, 'calculator');
  assert.equal(view.content_group, 'calculator', 'content_group is a GA4 built-in, so it costs no custom dimension');
  assert.equal(view.page_path, '/calculator/');
  assert.equal(view.referrer_host, 'direct');
});

test('no shipmath.* or drill-through event reaches GA4', () => {
  const page = run();
  assert.ok(page.postHogCaptures.length > 0, 'PostHog must still receive the taxonomy');
  assert.ok(
    page.postHogCaptures.some(c => c.event === 'shipmath.landing'),
    'shipmath.landing belongs to PostHog'
  );
  for (const { event } of page.ga4Events) {
    assert.equal(event, 'page_view', `GA4 must receive only page_view, got ${event}`);
  }
});

test('google signals and ad personalisation are refused in the config call', () => {
  const options = run().configCall[2];
  assert.equal(options.allow_google_signals, false);
  assert.equal(options.allow_ad_personalization_signals, false);
  assert.equal(options.send_page_view, false, 'the page_view is sent explicitly, with page identity attached');
});

test('ad consent is denied by default, and denied before the first hit', () => {
  const page = run();
  const consent = page.consentCall;
  assert.ok(consent, 'a Consent Mode default must be set');

  const state = consent[2];
  assert.equal(state.ad_storage, 'denied');
  assert.equal(state.ad_user_data, 'denied');
  assert.equal(state.ad_personalization, 'denied');
  assert.equal(state.analytics_storage, 'granted');

  const commands = page.dataLayer.map(entry => entry[0]);
  assert.ok(
    commands.indexOf('consent') < commands.indexOf('config'),
    'consent must be set before config'
  );
});

test('without consent no Google script loads and no gtag call is made', () => {
  const page = run({ consent: 'rejected' });
  assert.equal(page.gtagScripts().length, 0, 'gtag must not load before consent');
  assert.equal(page.ga4Events.length, 0);
  assert.equal(page.dataLayer.length, 0, 'nothing may be queued for GA4 either');
});

test('same-page GA4 reconsent restores SDK and kill switch without PostHog', () => {
  const page = run({ posthogKey: '' });
  assert.equal(page.window.__SHIP_MATH_CANCEL_GA4__(), true);
  assert.equal(page.window['ga-disable-G-HZ5QPD3M31'], true);
  page.window.__SHIP_MATH_RESUME_ANALYTICS__();
  assert.equal(page.gtagScripts().length, 2, 'resume must replace the canceled Google loader');
  assert.equal(page.window['ga-disable-G-HZ5QPD3M31'], false);
  page.window.__SHIP_MATH_RESUME_ANALYTICS__();
  assert.equal(page.gtagScripts().length, 2, 'already active resume must not duplicate the loader');
  assert.equal(page.window.dataLayer.filter(x => x[0] === 'event').length, 1, 'reconsent must not duplicate the page_view');
});

test('GA4 resume rechecks consent and DNT before loading', () => {
  for (const deny of ['consent', 'dnt']) {
    const page = run({ posthogKey: '' });
    page.window.__SHIP_MATH_CANCEL_GA4__();
    if (deny === 'consent') page.window.localStorage.getItem = () => 'rejected';
    else page.window.navigator.doNotTrack = '1';
    page.window.__SHIP_MATH_RESUME_ANALYTICS__();
    assert.equal(page.gtagScripts().length, 1, 'denied resume must not insert another Google SDK');
    assert.equal(page.window['ga-disable-G-HZ5QPD3M31'], true);
    assert.equal(page.window.dataLayer.filter(x => x[0] === 'event').length, 1);
  }
});

test('withdrawal detaches a pending gtag load and disables the property', () => {
  const page = run();
  const script = page.gtagScripts()[0];
  assert.equal(page.window.__SHIP_MATH_CANCEL_GA4__(), true, 'a pending gtag load must report as canceled');
  assert.ok(page.removed.includes(script), 'the gtag element must be detached');
  assert.equal(
    page.window['ga-disable-G-HZ5QPD3M31'], true,
    "an already-loaded gtag must be stopped by Google's documented kill switch"
  );
});