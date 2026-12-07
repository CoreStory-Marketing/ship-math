
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module !== null && module.exports) {
    module.exports = factory();
  } else {
    root.ShipMathInputTelemetry = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function create(options) {
    var delay = options.delay;
    var setTimeoutFn = options.setTimeout;
    var clearTimeoutFn = options.clearTimeout;
    var capture = options.capture;
    var timers = Object.create(null);
    var pending = Object.create(null);

    function emit(controlId, bucket) {
      capture(controlId, bucket);
    }

    function input(controlId, bucket) {
      if (!Object.prototype.hasOwnProperty.call(pending, controlId)) {
        pending[controlId] = bucket;
        emit(controlId, bucket);
      } else {
        pending[controlId] = bucket;
      }
      if (Object.prototype.hasOwnProperty.call(timers, controlId)) {
        clearTimeoutFn(timers[controlId]);
      }
      timers[controlId] = setTimeoutFn(function () {
        var settledBucket = pending[controlId];
        delete pending[controlId];
        delete timers[controlId];
        emit(controlId, settledBucket);
      }, delay);
    }

    function cancel() {
      Object.keys(timers).forEach(function (id) { clearTimeoutFn(timers[id]); });
      timers = Object.create(null); pending = Object.create(null);
    }
    return { input: input, cancel: cancel };
  }

  return { create: create };
});