
(function (window, document) {
  'use strict';

  var CONSENT_KEY = 'ship_math_analytics_consent';
  var ACCEPTED = 'accepted';
  var REJECTED = 'rejected';
  var loaded = false;
  var adapterScript = null;
  var deniedInDocument = false;

  function allowed() {
    var nav = window.navigator || {};
    var dnt = [nav.doNotTrack, nav.msDoNotTrack, window.doNotTrack];
    return !deniedInDocument && !dnt.some(function (v) { return v === '1' || v === 'yes'; }) && choice() === ACCEPTED;
  }
  window.__SHIP_MATH_ANALYTICS_ALLOWED__ = allowed;

  var proxy = {
    capture: function () {
      var active = window.ShipMathAnalytics;
      if (!allowed() || !active || active === proxy) return;
      return active.capture.apply(active, arguments);
    },
    bucket: function (value, edges, labels) {
      var active = window.ShipMathAnalytics;
      if (active && active !== proxy) return active.bucket(value, edges, labels);
      for (var i = 0; i < edges.length; i += 1) if (value <= edges[i]) return labels[i];
      return labels[labels.length - 1];
    }
  };
  window.ShipMathAnalytics = proxy;

  function choice() {
    try { return window.localStorage.getItem(CONSENT_KEY); } catch (_error) { return null; }
  }

  function remember(value) {
    try { window.localStorage.setItem(CONSENT_KEY, value); return choice() === value; } catch (_error) { return false; }
  }

  function isPostHogKey(key) {
    return /^ph_.*_posthog/.test(key) || /^__ph_opt_in_out_/.test(key);
  }

  function isGa4Key(key) {
    return /^_ga($|_)/.test(key) || /^ga-disable-/.test(key);
  }

  function isAnalyticsKey(key) {
    return isPostHogKey(key) || isGa4Key(key);
  }

  function purgePostHogPersistence() {
    try {
      var localKeys = Object.keys(window.localStorage);
      for (var i = 0; i < window.localStorage.length; i += 1) localKeys.push(window.localStorage.key(i));
      localKeys.forEach(function (key) {
        if (isAnalyticsKey(key)) window.localStorage.removeItem(key);
      });
      if (window.sessionStorage) {
        var sessionKeys = Object.keys(window.sessionStorage);
        for (var j = 0; j < window.sessionStorage.length; j += 1) sessionKeys.push(window.sessionStorage.key(j));
        sessionKeys.forEach(function (key) {
          if (isAnalyticsKey(key)) window.sessionStorage.removeItem(key);
        });
      }
    } catch (_error) { /* storage may be unavailable */ }
    (document.cookie || '').split(';').forEach(function (part) {
      var name = part.split('=')[0].trim();
      if (isAnalyticsKey(name)) {
        document.cookie = name + '=; Max-Age=0; path=/; SameSite=Lax';
        if (window.location && window.location.hostname) {
          document.cookie = name + '=; Max-Age=0; path=/; domain=.' + window.location.hostname + '; SameSite=Lax';
          var registrable = window.location.hostname.split('.').slice(-2).join('.');
          if (registrable !== window.location.hostname) {
            document.cookie = name + '=; Max-Age=0; path=/; domain=.' + registrable + '; SameSite=Lax';
          }
        }
      }
    });
  }

  function loadAnalytics() {
    if (!allowed()) return;
    if (loaded) {
      if (window.__SHIP_MATH_RESUME_ANALYTICS__) window.__SHIP_MATH_RESUME_ANALYTICS__();

      return;
    }
    loaded = true;
    var script = document.createElement('script');
    adapterScript = script;
    script.src = 'analytics.js';
    script.async = true;
    script.onload = function () { adapterScript = null; loaded = !!window.__SHIP_MATH_RESUME_ANALYTICS__; };
    script.onerror = function () { adapterScript = null; loaded = false; };
    document.head.appendChild(script);
  }

  function reject() {
    deniedInDocument = true;
    remember(REJECTED);
    suspend();
  }

  function suspend() {
    if (window.__SHIP_MATH_CANCEL_INPUT_TELEMETRY__) window.__SHIP_MATH_CANCEL_INPUT_TELEMETRY__();
    if (window.__SHIP_MATH_REVOKE_TRANSPORT__) window.__SHIP_MATH_REVOKE_TRANSPORT__();
    if (window.__SHIP_MATH_CANCEL_ANALYTICS_LOAD__) window.__SHIP_MATH_CANCEL_ANALYTICS_LOAD__();
    if (window.__SHIP_MATH_CANCEL_GA4__) window.__SHIP_MATH_CANCEL_GA4__();
    if (adapterScript && adapterScript.parentNode) adapterScript.parentNode.removeChild(adapterScript);
    if (adapterScript && !window.__SHIP_MATH_RESUME_ANALYTICS__) loaded = false;
    adapterScript = null;
    if (window.posthog && window.posthog.__loaded && window.posthog.opt_out_capturing) window.posthog.opt_out_capturing();
    window.ShipMathAnalytics = proxy;
    purgePostHogPersistence();
  }

  var banner;
  var accept;
  var rejectButton;
  var manage;

  function initialize() {
    banner = document.querySelector('[data-analytics-consent]');
    accept = document.querySelector('[data-consent-accept]');
    rejectButton = document.querySelector('[data-consent-reject]');
    manage = document.querySelector('[data-consent-manage]');
    if (!banner || !accept || !rejectButton || !manage) return;

    accept.addEventListener('click', function () {
      deniedInDocument = !remember(ACCEPTED);
      closeBanner();
      loadAnalytics();
    });
    rejectButton.addEventListener('click', function () {
      reject();
      closeBanner();
    });
    manage.addEventListener('click', openBanner);

    if (choice() === ACCEPTED) {
      closeBanner();
      loadAnalytics();
    } else if (choice() === REJECTED) {
      closeBanner();
      purgePostHogPersistence();
    } else {
      purgePostHogPersistence();
      banner.hidden = false;
    }
  }

  function closeBanner() { banner.hidden = true; }
  function reconcile() {
    if (allowed()) loadAnalytics();
    else suspend();
  }
  window.addEventListener('storage', function (event) {
    if (event.key === CONSENT_KEY || event.key === null) reconcile();
  });
  window.addEventListener('pageshow', reconcile);
  window.addEventListener('focus', reconcile);
  document.addEventListener('visibilitychange', reconcile);
  function openBanner() {
    banner.hidden = false;
    accept.focus();
  }

  if (document.querySelector('[data-analytics-consent]')) initialize();
  else document.addEventListener('DOMContentLoaded', initialize, { once: true });
}(window, document));