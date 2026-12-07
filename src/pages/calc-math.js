
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module !== null && module.exports) {
    module.exports = factory();
  } else {
    root.ShipMathCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function baseline(ma, mb, mc) {
    return (ma + mb + mc) / 3;
  }

  function saved(baselineHours, assistedHours) {
    return Math.max(0, baselineHours - assistedHours);
  }

  function dollars(savedHours, ratePerHour) {
    return savedHours * ratePerHour;
  }

  function tokenCost(tokensMillions, pricePerMillion) {
    return tokensMillions * pricePerMillion;
  }

  function roi(dollarsRecovered, cost) {
    return cost > 0 ? dollarsRecovered / cost : 0;
  }

  function ppc(points, credited) {
    return credited > 0 ? points / credited : 0;
  }

  function ppa(points, calls) {
    return calls > 0 ? points / calls : 0;
  }

  function hpc(savedHours, credited) {
    return credited > 0 ? savedHours / credited : 0;
  }

  function tpm(tokensMillions) {
    return tokensMillions > 0 ? 1 / tokensMillions : 0;
  }

  function yieldGap(calls, credited) {
    return credited > 0 ? calls / credited : 0;
  }

  function clampCredited(credited, calls) {
    return Math.min(credited, calls);
  }

  function compute(inputs) {
    var credited = clampCredited(inputs.credited, inputs.calls);
    var baselineHours = baseline(inputs.ma, inputs.mb, inputs.mc);
    var savedHours = saved(baselineHours, inputs.assisted);
    var usd = dollars(savedHours, inputs.rate);
    var cost = tokenCost(inputs.tokens, inputs.price);
    return {
      credited: credited,
      baseline: baselineHours,
      saved: savedHours,
      dollars: usd,
      tokenCost: cost,
      roi: roi(usd, cost),
      ppc: ppc(inputs.points, credited),
      ppa: ppa(inputs.points, inputs.calls),
      hpc: hpc(savedHours, credited),
      tpm: tpm(inputs.tokens),
      yield: yieldGap(inputs.calls, credited)
    };
  }

  return {
    baseline: baseline,
    saved: saved,
    dollars: dollars,
    tokenCost: tokenCost,
    roi: roi,
    ppc: ppc,
    ppa: ppa,
    hpc: hpc,
    tpm: tpm,
    yield: yieldGap,
    clampCredited: clampCredited,
    compute: compute
  };
});