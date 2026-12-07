
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module !== null && module.exports) {
    module.exports = factory();
  } else {
    root.ShipMathAnalyticsConfig = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var APPROVED_HOST = 'https://posthog.lab.corestory.ai';

  var KEY_PLACEHOLDER = 'phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY';

  var KEY_SHAPE = /^phc_[A-Za-z0-9_-]{30,}$/;

  var GA4_MEASUREMENT_ID = 'G-HZ5QPD3M31';

  var GA4_SHAPE = /^G-[A-Z0-9]{6,}$/;

  function text(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function resolve(config) {
    if (!config || typeof config !== 'object') return { enabled: false, reason: 'no_config_block' };

    var key = text(config.key);
    var host = text(config.host);
    var pageId = text(config.pageId);

    if (!key) return { enabled: false, reason: 'missing_key' };
    if (key === KEY_PLACEHOLDER) {
      return { enabled: false, reason: 'unsubstituted_key' };
    }
    if (!KEY_SHAPE.test(key)) return { enabled: false, reason: 'malformed_key' };
    if (!host) return { enabled: false, reason: 'missing_host' };
    if (host !== APPROVED_HOST) return { enabled: false, reason: 'unapproved_host' };
    if (!pageId) return { enabled: false, reason: 'missing_page_id' };

    return { enabled: true, projectKey: key, host: APPROVED_HOST, pageId: pageId };
  }

  function resolveGa4() {
    return { enabled: false, reason: 'enhanced_measurement_unverified' };
  }

  return {
    APPROVED_HOST: APPROVED_HOST,
    KEY_PLACEHOLDER: KEY_PLACEHOLDER,
    GA4_MEASUREMENT_ID: GA4_MEASUREMENT_ID,
    resolve: resolve,
    resolveGa4: resolveGa4
  };
});