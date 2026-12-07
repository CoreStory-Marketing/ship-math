
// Contains a modified PostHog bootstrap: local consent, loading and cancellation
// behavior differs from upstream. See THIRD-PARTY-NOTICES.md and the scoped
// PostHog/Mixpanel license in licenses/PostHog-LICENSE.txt.
(function (window, document) {
  'use strict';

  if (window.__SHIP_MATH_RESUME_ANALYTICS__) {
    window.__SHIP_MATH_RESUME_ANALYTICS__();
    return;
  }
  var sdkScript;
  var visitsQueued = false;

  var resolver = window.ShipMathAnalyticsConfig;
  if (!resolver || typeof resolver.resolve !== 'function') return;
  var routing = resolver.resolve(window.SHIP_MATH_ANALYTICS);
  var posthogEnabled = routing.enabled;
  if (!routing.enabled) {
    if (window.console && window.console.info) {
      window.console.info('[ship-math] analytics disabled: ' + routing.reason);
    }
  }
  var rawConfig = window.SHIP_MATH_ANALYTICS || {};
  var config = {
    key: routing.projectKey,
    host: routing.host,
    pageId: routing.pageId || rawConfig.pageId || 'unknown'
  };

  function allowed() {
    if (window.__SHIP_MATH_ANALYTICS_ALLOWED__) return window.__SHIP_MATH_ANALYTICS_ALLOWED__();
    var nav = window.navigator || {};
    if ([nav.doNotTrack, nav.msDoNotTrack, window.doNotTrack].some(function (v) { return v === '1' || v === 'yes'; })) return false;
    try { return window.localStorage.getItem('ship_math_analytics_consent') === 'accepted'; }
    catch (_error) { return false; }
  }
  function installConsentTransport(host, consent) {
    var disabled = { ready: false, authorize: function () { return null; }, revoke: function () {} };
    var origin;
    try { origin = new URL(host).origin; } catch (_) { return disabled; }
    if (typeof window.fetch !== 'function' || typeof AbortController !== 'function' ||
        typeof Response !== 'function' || typeof XMLHttpRequest === 'undefined') return disabled;
    var authorized = new Map();
    var pending = new Set();
    var nativeFetch = window.fetch.bind(window);
    var nativeBeacon = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
    var xhrOpen = XMLHttpRequest.prototype.open;
    var xhrSend = XMLHttpRequest.prototype.send;
    var xhrTargets = new WeakMap();
    function target(input) {
      var request = input && Object.prototype.toString.call(input) === '[object Request]';
      var text = request ? input.url : String(input);
      return { provider: new URL(text, location.href).origin === origin, value: request ? input : text, request: request };
    }
    function revoke() {
      authorized.clear();
      pending.forEach(function (controller) { controller.abort(); });
      pending.clear();
    }
    function active() {
      try { if (consent()) return true; } catch (_) { /* fail closed */ }
      revoke();
      return false;
    }
    function canonical(value) {
      if (value === null || typeof value !== 'object') return JSON.stringify(value);
      if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
      return '{' + Object.keys(value).sort().map(function (key) {
        return JSON.stringify(key) + ':' + canonical(value[key]);
      }).join(',') + '}';
    }
    function permittedEvent(event) {
      return event && typeof event.uuid === 'string' && authorized.get(event.uuid) === canonical(event);
    }
    function permit(body) {
      if (!active() || typeof body !== 'string') return false;
      try {
        var payload = JSON.parse(body);
        if (Array.isArray(payload)) return payload.length > 0 && payload.every(permittedEvent);
        if (payload && Array.isArray(payload.batch)) {
          if (Object.keys(payload).sort().join(',') !== 'api_key,batch,sent_at' ||
              typeof payload.sent_at !== 'string' || new Date(payload.sent_at).toISOString() !== payload.sent_at) return false;
          return payload.batch.length > 0 && payload.batch.every(function (event) {
            return permittedEvent(event) && event.properties && event.properties.token === payload.api_key;
          });
        }
        return permittedEvent(payload);
      } catch (_) { return false; }
    }
    function drop() { return Promise.resolve(new Response('', { status: 400 })); }
    window.fetch = function (input, options) {
      var destination;
      try { destination = target(input); } catch (_) { return drop(); }
      if (!destination.provider) return nativeFetch(destination.value, options);
      if (!options || typeof options.body === 'undefined') {
        if (destination.request && active()) {
          try { return input.clone().text().then(function (body) {
            return window.fetch(input, Object.assign({}, options, { body: body }));
          }, drop); } catch (_) { return drop(); }
        }
        return drop();
      }
      if (!permit(options.body)) return drop();
      var controller = new AbortController();
      var signal = Object.prototype.hasOwnProperty.call(options, 'signal') ? options.signal : destination.request ? input.signal : null;
      var abort = function () { controller.abort(); };
      function cleanup() {
        pending.delete(controller);
        if (signal) signal.removeEventListener('abort', abort);
      }
      if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener('abort', abort, { once: true });
      }
      pending.add(controller);
      try {
        return Promise.resolve(nativeFetch(destination.value, Object.assign({}, options, { signal: controller.signal }))).finally(cleanup);
      } catch (error) { cleanup(); throw error; }
    };
    if (nativeBeacon) navigator.sendBeacon = function (input, body) {
      var destination;
      try { destination = target(input); } catch (_) { return true; }
      if (destination.provider) { active(); return true; }
      return nativeBeacon(destination.value, body);
    };
    XMLHttpRequest.prototype.open = function (method, input) {
      var destination;
      try { destination = target(input); } catch (_) { xhrTargets.set(this, true); return; }
      xhrTargets.set(this, destination.provider);
      var args = Array.prototype.slice.call(arguments); args[1] = destination.value;
      return xhrOpen.apply(this, args);
    };
    XMLHttpRequest.prototype.send = function () {
      if (xhrTargets.get(this)) { active(); this.abort(); return; }
      return xhrSend.apply(this, arguments);
    };
    return {
      ready: true,
      authorize: function (event) {
        if (!active() || !event || typeof event.uuid !== 'string' || authorized.size >= 4096) return null;
        try { authorized.set(event.uuid, canonical(JSON.parse(JSON.stringify(event)))); }
        catch (_) { return null; }
        return event;
      },
      revoke: revoke
    };
  }

  var consentTransport = installConsentTransport(config.host, allowed);
  window.__SHIP_MATH_REVOKE_TRANSPORT__ = consentTransport.revoke;
  if (!allowed()) return;

  function startPostHog() {
    if (!posthogEnabled || !consentTransport.ready || !allowed()) return;
    if (window.posthog && window.posthog.__loaded) {
      if (window.posthog.opt_in_capturing) window.posthog.opt_in_capturing({ captureEventName: false });
      return;
    }
    if (sdkScript) return;
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split('.');2===o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement('script')).type='text/javascript',p.async=!0,p.src=s.api_host.replace('.i.posthog.com','-assets.i.posthog.com')+'/static/array.js',sdkScript=p,(r=t.getElementsByTagName('script')[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a='posthog',u.people=u.people||[],u.toString=function(t){var e='posthog';return'posthog'!==a&&(e+='.'+a),t||(e+=' (stub)'),e},u.people.toString=function(){return u.toString(1)+'.people (stub)'},o='capture identify alias people.set people.set_once reset groups register register_once unregister opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing get_distinct_id get_groups get_feature_flag isFeatureEnabled onFeatureFlags set_config startSessionRecording stopSessionRecording'.split(' '),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  window.__SHIP_MATH_CANCEL_ANALYTICS_LOAD__ = function () {
    if (window.posthog && window.posthog.__loaded) return false;
    var canceled = !!(sdkScript && sdkScript.parentNode);
    if (canceled) sdkScript.parentNode.removeChild(sdkScript);
    sdkScript = null;
    if (Array.isArray(window.posthog)) {
      window.posthog.length = 0;
      if (window.posthog._i) window.posthog._i.length = 0;
      if (!window.posthog.__loaded) window.posthog = [];
      visitsQueued = false;
    }
    return canceled;
  };

  window.posthog.init(config.key, {
    api_host: config.host,
    api_transport: 'fetch',
    disable_beacon: true,
    disable_compression: true,
    request_batching: false,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_performance: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_conversations: true,
    disable_product_tours: true,
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    respect_dnt: true,
    persistence: 'memory',
    before_send: function (event) {
      if (!allowed()) return null;
      var allowedEvents = {
        'shipmath.landing': true,
        'shipmath.section_reached': true,
        'shipmath.calculator_started': true,
        'shipmath.calculator_input_changed': true,
        'shipmath.calculator_result_computed': true,
        'shipmath.talk_to_expert_clicked': true,
        'content.opened': true,
        'external_source.opened': true
      };
      try {
        if (window.localStorage.getItem('ship_math_analytics_consent') !== 'accepted') return null;
      } catch (_error) { return null; }
      if (!event) return null;
      if (!Object.prototype.hasOwnProperty.call(allowedEvents, event.event)) return null;
      var properties = event.properties || {};
      var safe = {
        token: properties.token,
        distinct_id: properties.distinct_id,
        $process_person_profile: false,
        site: properties.site,
        site_id: properties.site_id,
        page_id: properties.page_id,
        page_path: properties.page_path,
        referrer_host: properties.referrer_host,
        utm_source: properties.utm_source,
        utm_medium: properties.utm_medium,
        utm_campaign: properties.utm_campaign,
        utm_content: properties.utm_content,
        utm_term: properties.utm_term
      };
      if (event.event === 'shipmath.landing') safe.landing_type = properties.landing_type;
      if (event.event === 'shipmath.section_reached') {
        safe.section_id = properties.section_id;
        safe.section_order = properties.section_order;
      }
      if (event.event === 'shipmath.calculator_started' || event.event === 'shipmath.calculator_input_changed') {
        safe.control_id = properties.control_id;
      }
      if (event.event === 'shipmath.calculator_input_changed') safe.value_bucket = properties.value_bucket;
      if (event.event === 'shipmath.calculator_result_computed') {
        safe.hours_saved_bucket = properties.hours_saved_bucket;
        safe.roi_bucket = properties.roi_bucket;
        safe.has_positive_savings = properties.has_positive_savings;
      }
      if (event.event === 'shipmath.talk_to_expert_clicked') {
        safe.cta_location = properties.cta_location;
        safe.destination = properties.destination;
      }
      if (event.event === 'content.opened' || event.event === 'external_source.opened') {
        safe.content_id = properties.content_id;
        safe.content_type = properties.content_type;
        safe.surface = properties.surface;
        safe.event_origin = properties.event_origin;
        safe.destination_host = properties.destination_host;
        safe.destination_type = properties.destination_type;
      }
      event.properties = safe;
      delete event.$set;
      delete event.$set_once;
      delete event.$unset;
      return consentTransport.authorize(event);
    }
    });
  }

  function params() {
    var search = new URLSearchParams(window.location.search);
    return {
      site: 'ship-math',
      site_id: 'ship-math',
      page_id: config.pageId,
      page_path: window.location.pathname || '/',
      referrer_host: document.referrer ? new URL(document.referrer).hostname : 'direct',
      utm_source: search.get('utm_source') || undefined,
      utm_medium: search.get('utm_medium') || undefined,
      utm_campaign: search.get('utm_campaign') || undefined,
      utm_content: search.get('utm_content') || undefined,
      utm_term: search.get('utm_term') || undefined
    };
  }

  var base = params();
  var adapter = {
    capture: function (event, properties, options) {
      if (!allowed()) return;
      try {
        if (window.localStorage.getItem('ship_math_analytics_consent') !== 'accepted') return;
      } catch (_error) { return; }
      if (posthogEnabled) {
        window.posthog.capture(event, Object.assign({}, base, properties || {}), Object.assign({}, options || {}, { transport: 'fetch' }));
      }
    },
    bucket: function (value, edges, labels) {
      for (var i = 0; i < edges.length; i += 1) if (value <= edges[i]) return labels[i];
      return labels[labels.length - 1];
    }
  };
  window.__SHIP_MATH_RESUME_ANALYTICS__ = function () {
    if (!allowed()) return;
    window.ShipMathAnalytics = adapter;
    startPostHog();
    startGa4();
    captureVisit();
  };
  window.ShipMathAnalytics = adapter;

  var ga4 = typeof resolver.resolveGa4 === 'function'
    ? resolver.resolveGa4()
    : { enabled: false, reason: 'no_ga4_resolver' };
  if (window.navigator && window.navigator.doNotTrack === '1') {
    ga4 = { enabled: false, reason: 'do_not_track' };
  }
  var ga4Script = null;
  var ga4Queued = false;

  if (!ga4.enabled) {
    if (window.console && window.console.info) {
      window.console.info('[ship-math] GA4 disabled: ' + ga4.reason);
    }
  }

  function startGa4() {
    if (!ga4.enabled || !allowed()) return;
    window['ga-disable-' + ga4.measurementId] = false;
    if (ga4Script) return;
    try {
      if (window.localStorage.getItem('ship_math_analytics_consent') !== 'accepted') return;
    } catch (_error) { return; }
    window['ga-disable-' + ga4.measurementId] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

    var firstScript = document.getElementsByTagName('script')[0];
    ga4Script = document.createElement('script');
    ga4Script.async = true;
    ga4Script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4.measurementId);
    if (firstScript && firstScript.parentNode) firstScript.parentNode.insertBefore(ga4Script, firstScript);
    if (ga4Queued) return;
    ga4Queued = true;

    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted'
    });

    window.gtag('js', new Date());
    window.gtag('config', ga4.measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      send_page_view: false
    });

    window.gtag('event', 'page_view', {
      site: base.site,
      page_id: base.page_id,
      page_path: base.page_path,
      referrer_host: base.referrer_host,
      content_group: config.pageId,
      page_title: document.title || '',
      page_location: window.location.href
    });
  }

  startPostHog();
  startGa4();

  window.__SHIP_MATH_CANCEL_GA4__ = function () {
    var canceled = !!(ga4Script && ga4Script.parentNode);
    if (canceled) ga4Script.parentNode.removeChild(ga4Script);
    ga4Script = null;
    if (ga4.enabled) window['ga-disable-' + ga4.measurementId] = true;
    return canceled;
  };

  function captureVisit() {
    if (!posthogEnabled || !allowed() || visitsQueued) return;
    visitsQueued = true;
    window.ShipMathAnalytics.capture('shipmath.landing', { landing_type: config.pageId });
    if ((document.referrer ? new URL(document.referrer).host : '') !== window.location.host) {
      window.ShipMathAnalytics.capture('content.opened', {
        content_id: 'ship-math/' + config.pageId,
        content_type: config.pageId,
        surface: 'page',
        event_origin: 'entry'
      });
    }
  }
  captureVisit();

  var UNLOAD_SAFE = { send_instantly: true, transport: 'fetch' };

  function surfaceOf(element) {
    var scope = element.closest && element.closest('[data-surface]');
    return (scope && scope.dataset.surface) || 'page';
  }

  function describeOpen(link) {
    var href = link.getAttribute('href');
    if (!href) return null;

    var url;
    try { url = new URL(href, window.location.href); } catch (_error) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

    var external = url.host !== window.location.host;
    var annotated = !!(link.dataset.contentId || link.dataset.contentType || link.dataset.external);
    if (!external && url.pathname === window.location.pathname && !annotated) return null;

    var contentType = link.dataset.contentType || link.dataset.external || (external ? 'external' : 'page');
    return {
      external: external,
      properties: {
        content_id: link.dataset.contentId || (url.host + url.pathname).replace(/\/$/, ''),
        content_type: contentType,
        surface: surfaceOf(link),
        event_origin: 'link_click'
      },
      destination: {
        destination_host: url.host,
        destination_type: link.dataset.external || contentType
      }
    };
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;

    var opened = describeOpen(link);
    if (opened) {
      window.ShipMathAnalytics.capture('content.opened', opened.properties, UNLOAD_SAFE);
      if (opened.external) {
        var hop = Object.assign({}, opened.properties, opened.destination);
        window.ShipMathAnalytics.capture('external_source.opened', hop, UNLOAD_SAFE);
      }
    }

    if (link.matches('a[href*="/talk-to-an-expert"]')) {
      window.ShipMathAnalytics.capture('shipmath.talk_to_expert_clicked', {
        cta_location: link.dataset.ctaLocation || 'unspecified',
        destination: link.href
      }, UNLOAD_SAFE);
    }
  });


}(window, document));