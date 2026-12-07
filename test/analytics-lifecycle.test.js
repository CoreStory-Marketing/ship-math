const { browserTransport } = require('./helpers/browser-transport');
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const pages = path.join(__dirname, '../src/pages');
const resolver = require(path.join(pages, 'analytics-config.js'));

function page({ consent = null, dnt, key = 'phc_' + 'S'.repeat(40), ga4 = true } = {}) {
  const values = { ship_math_analytics_consent: consent };
  let failWrite = false, failRead = false;
  const storage = {
    getItem(k) { if (failRead) throw Error('storage unavailable'); return values[k] || null; },
    setItem(k, v) { if (failWrite) throw Error('storage unavailable'); values[k] = v; },
    removeItem(k) { delete values[k]; }, key(i) { return Object.keys(values)[i]; },
    get length() { return Object.keys(values).length; }
  };
  const nodes = {}, listeners = {}, windowListeners = {}, scripts = [], captures = [];
  for (const name of ['analytics-consent', 'consent-accept', 'consent-reject', 'consent-manage']) {
    nodes[name] = { hidden: false, focus() {}, addEventListener(type, fn) { this[type] = fn; } };
  }
  const parent = {
    appendChild(n) { scripts.push(n); n.parentNode = parent; },
    insertBefore(n) { this.appendChild(n); },
    removeChild(n) { n.parentNode = null; }
  };
  const document = {
    referrer: '', title: 'Test', cookie: '', visibilityState: 'visible', head: parent,
    querySelector: selector => nodes[selector.slice(6, -1)],
    createElement: () => ({}), getElementsByTagName: () => [{ parentNode: parent }],
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }
  };
  const window = {
    navigator: { doNotTrack: dnt }, localStorage: storage, sessionStorage: storage,
    location: { search: '', pathname: '/', href: 'https://example.test/', host: 'example.test', hostname: 'example.test' },
    SHIP_MATH_ANALYTICS: { key, host: resolver.APPROVED_HOST, pageId: 'explainer' },
    ShipMathAnalyticsConfig: { ...resolver, resolveGa4: () => ga4 ? { enabled: true, measurementId: resolver.GA4_MEASUREMENT_ID } : { enabled: false } },
    addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); }
  };
  const context = vm.createContext({ ...browserTransport(window), window, document, URL, URLSearchParams, Object, Array });
  const run = name => vm.runInContext(fs.readFileSync(path.join(pages, name), 'utf8'), context);
  run('analytics-consent.js');
  function loadAdapter() {
    const script = scripts.filter(s => s.src === 'analytics.js' && s.parentNode).at(-1);
    if (script && !script.executed) { script.executed = true; run('analytics.js'); script.onload(); }
  }
  function loadSdk() {
    if (!Array.isArray(window.posthog) || !window.posthog._i?.length) return;
    const stub = window.posthog, options = stub._i[0][1];
    let optedOut = false;
    window.posthog = {
      __loaded: true, __SV: 1, init() { throw Error('loaded SDK reinitialized'); },
      capture(event, properties) { if (!optedOut && options.before_send({ uuid: require("node:crypto").randomUUID(), uuid: require("node:crypto").randomUUID(), event, properties })) captures.push(event); },
      opt_in_capturing() { optedOut = false; }, opt_out_capturing() { optedOut = true; },
      has_opted_out_capturing: () => optedOut
    };
    for (const [name, ...args] of stub) window.posthog[name]?.(...args);
    const script = scripts.filter(s => /static\/array\.js$/.test(s.src) && s.parentNode).at(-1);
    script?.onload?.();
  }
  return {
    window, document, scripts, captures, listeners, loadAdapter, loadSdk, run,
    click(name) { nodes['consent-' + name].click(); },
    outbound() {
      const link = { dataset: {}, getAttribute: () => 'https://elsewhere.test/article', closest: () => null, matches: () => false };
      for (const fn of listeners.click || []) fn({ target: { closest: () => link } });
    },
    signal(type, event = {}) { for (const fn of windowListeners[type] || []) fn(event); },
    storage(value) { values.ship_math_analytics_consent = value; },
    failWrites(value = true) { failWrite = value; }, failReads(value = true) { failRead = value; },
    views() { return (window.dataLayer || []).filter(x => x[0] === 'event' && x[1] === 'page_view').length; },
    sdkLoads() { return scripts.filter(s => /static\/array\.js$/.test(s.src)).length; }
  };
}

test('DNT blocks both configured SDKs on initial acceptance and resume', () => {
  for (const dnt of ['1', 'yes']) {
    const p = page({ consent: 'accepted', dnt }); p.loadAdapter();
    assert.equal(p.sdkLoads(), 0); assert.equal(p.views(), 0);
    p.click('reject'); p.click('accept'); p.loadAdapter();
    assert.equal(p.sdkLoads(), 0); assert.equal(p.views(), 0);
  }
  const p = page(); p.click('accept'); p.loadAdapter(); p.loadSdk();
  p.click('reject'); p.window.navigator.doNotTrack = '1'; p.click('accept'); p.loadAdapter();
  p.outbound(); assert.equal(p.captures.length, 2);
  assert.equal(p.window['ga-disable-G-HZ5QPD3M31'], true);
});

test('failed withdrawal persistence stays denied through lifecycle until explicit successful acceptance', () => {
  const p = page(); p.click('accept'); p.loadAdapter(); p.loadSdk();
  p.failWrites(); p.click('reject');
  p.signal('pageshow'); p.outbound();
  assert.equal(p.captures.length, 2);
  p.click('accept'); p.outbound(); assert.equal(p.captures.length, 2);
  p.failWrites(false); p.click('accept'); p.outbound(); assert.equal(p.captures.length, 4);
});

test('cross-tab withdrawal and storage clear stop capture and lifecycle rechecks unreadable storage', () => {
  const p = page(); p.click('accept'); p.loadAdapter(); p.loadSdk();
  for (const value of ['rejected', null]) {
    p.storage(value); p.signal('storage', { key: value ? 'ship_math_analytics_consent' : null });
    assert.equal(p.window.posthog.has_opted_out_capturing(), true);
    p.outbound();
    p.storage('accepted'); p.signal('storage', { key: 'ship_math_analytics_consent' });
    assert.equal(p.window.posthog.has_opted_out_capturing(), false);
  }
  p.failReads(); p.signal('pageshow');
  assert.equal(p.window.posthog.has_opted_out_capturing(), true);
  assert.equal(p.views(), 1); assert.equal(p.captures.length, 2);
});

test('adapter download failure and withdrawal before execution remain retryable', () => {
  const p = page(); p.click('accept');
  p.scripts.at(-1).onerror(); p.click('accept'); p.loadAdapter(); p.loadSdk();
  assert.equal(p.views(), 1); assert.equal(p.captures.length, 2);
  const q = page(); q.click('accept'); q.click('reject'); q.loadAdapter();
  assert.equal(q.sdkLoads(), 0);
  q.click('accept'); q.loadAdapter(); q.loadSdk(); assert.equal(q.views(), 1);
});

test('legacy DNT sources gate resume while independent GA4 survives absent PostHog', () => {
  for (const field of ['msDoNotTrack', 'doNotTrack']) {
    const p = page({ key: '' });
    if (field === 'msDoNotTrack') p.window.navigator.msDoNotTrack = '1';
    else p.window.doNotTrack = 'yes';
    p.click('accept'); p.loadAdapter(); assert.equal(p.views(), 0);
    p.window.navigator.msDoNotTrack = '0'; p.window.doNotTrack = '0';
    p.click('accept'); p.loadAdapter(); assert.equal(p.views(), 1); assert.equal(p.sdkLoads(), 0);
  }
  const p = page({ ga4: false });p.click('accept');p.loadAdapter();p.loadSdk();
  assert.equal(p.views(), 0);assert.equal(p.captures.length, 2);
});

test('integrated loaded withdrawal/reaccept preserves one adapter, visit and click listener', () => {
  const p = page();
  p.click('accept'); p.loadAdapter(); p.loadSdk();
  p.click('reject'); p.click('accept'); p.loadAdapter(); p.loadSdk();
  assert.equal(p.sdkLoads(), 1);
  assert.equal(p.views(), 1);
  assert.equal(p.listeners.click.length, 1);
  assert.deepEqual(p.captures, ['shipmath.landing', 'content.opened']);
  p.outbound();
  assert.deepEqual(p.captures.slice(2), ['content.opened', 'external_source.opened']);
});

test('integrated pending withdrawal/reaccept restores init without duplicate listeners or GA4 view', () => {
  const p = page();
  p.click('accept'); p.loadAdapter();
  p.click('reject'); p.loadSdk();
  assert.equal(p.captures.length, 0);
  p.click('accept'); p.loadAdapter(); p.loadSdk();
  assert.equal(p.sdkLoads(), 2);
  assert.equal(p.views(), 1);
  assert.equal(p.listeners.click.length, 1);
  assert.deepEqual(p.captures, ['shipmath.landing', 'content.opened']);
  p.outbound();
  assert.deepEqual(p.captures.slice(2), ['content.opened', 'external_source.opened']);
});