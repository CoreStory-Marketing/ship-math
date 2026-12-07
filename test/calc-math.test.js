
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const calc = require('../src/pages/calc-math.js');

function closeTo(actual, expected, eps) {
  assert.ok(
    Math.abs(actual - expected) <= (eps || 1e-9),
    `expected ${actual} to be within ${eps || 1e-9} of ${expected}`
  );
}

const DEFAULTS = {
  points: 8,
  calls: 38,
  credited: 7,
  ma: 22,
  mb: 24,
  mc: 26,
  assisted: 6,
  rate: 120,
  tokens: 1.4,
  price: 12
};

test('baseline is the mean of the three model estimates', () => {
  assert.equal(calc.baseline(22, 24, 26), 24);
  assert.equal(calc.baseline(1, 1, 1), 1);
  closeTo(calc.baseline(1, 2, 2), 5 / 3);
});

test('saved floors at zero when assisted time exceeds baseline', () => {
  assert.equal(calc.saved(24, 6), 18);
  assert.equal(calc.saved(10, 10), 0);
  assert.equal(calc.saved(10, 25), 0); // slower with AI != negative savings
});

test('dollars = saved hours x rate', () => {
  assert.equal(calc.dollars(18, 120), 2160);
  assert.equal(calc.dollars(0, 300), 0);
});

test('tokenCost = millions x price per million', () => {
  closeTo(calc.tokenCost(1.4, 12), 16.8, 1e-9);
  assert.equal(calc.tokenCost(0, 30), 0);
});

test('roi guards zero token cost as 0, never Infinity or NaN', () => {
  assert.equal(calc.roi(2160, 0), 0);
  assert.equal(calc.roi(0, 0), 0);
  closeTo(calc.roi(2160, 16.8), 2160 / 16.8);
  assert.ok(Number.isFinite(calc.roi(1e9, 1e-9)));
});

test('ppc guards zero credited calls', () => {
  assert.equal(calc.ppc(8, 0), 0);
  closeTo(calc.ppc(8, 7), 8 / 7);
});

test('ppa guards zero total calls', () => {
  assert.equal(calc.ppa(8, 0), 0);
  closeTo(calc.ppa(8, 38), 8 / 38);
});

test('hpc guards zero credited calls', () => {
  assert.equal(calc.hpc(18, 0), 0);
  closeTo(calc.hpc(18, 7), 18 / 7);
});

test('tpm guards zero token spend', () => {
  assert.equal(calc.tpm(0), 0);
  closeTo(calc.tpm(1.4), 1 / 1.4);
});

test('yield guards zero credited calls', () => {
  assert.equal(calc.yield(38, 0), 0);
  closeTo(calc.yield(38, 7), 38 / 7);
});

test('clampCredited never exceeds total calls', () => {
  assert.equal(calc.clampCredited(120, 38), 38);
  assert.equal(calc.clampCredited(7, 38), 7);
  assert.equal(calc.clampCredited(0, 0), 0);
});

test('compute: representative ticket ENG-4821 (page defaults)', () => {
  const m = calc.compute(DEFAULTS);
  assert.equal(m.baseline, 24);
  assert.equal(m.saved, 18);
  assert.equal(m.dollars, 2160);
  closeTo(m.tokenCost, 16.8, 1e-9);
  closeTo(m.roi, 2160 / 16.8);
  assert.equal(m.credited, 7);
  closeTo(m.ppc, 8 / 7);
  closeTo(m.ppa, 8 / 38);
  closeTo(m.hpc, 18 / 7);
  closeTo(m.tpm, 1 / 1.4);
  closeTo(m.yield, 38 / 7);
});

test('compute: credited above calls is clamped and drives the ratios', () => {
  const m = calc.compute(Object.assign({}, DEFAULTS, { calls: 5, credited: 90 }));
  assert.equal(m.credited, 5);
  closeTo(m.ppc, 8 / 5); // uses clamped credited, not the raw 90
  assert.equal(m.yield, 1); // calls/credited with both clamped equal
});

test('compute: zero token cost yields roi 0 with dollars intact', () => {
  const m = calc.compute(Object.assign({}, DEFAULTS, { tokens: 0 }));
  assert.equal(m.tokenCost, 0);
  assert.equal(m.roi, 0);
  assert.equal(m.dollars, 2160);
  assert.equal(m.tpm, 0);
});

test('compute: assisted slower than baseline zeroes the savings chain', () => {
  const m = calc.compute(Object.assign({}, DEFAULTS, { assisted: 60 }));
  assert.equal(m.saved, 0);
  assert.equal(m.dollars, 0);
  assert.equal(m.roi, 0);
  assert.equal(m.hpc, 0);
});

test('compute: zero calls zeroes every per-call ratio via the clamp', () => {
  const m = calc.compute(Object.assign({}, DEFAULTS, { calls: 0, credited: 7 }));
  assert.equal(m.credited, 0);
  assert.equal(m.ppa, 0);
  assert.equal(m.ppc, 0);
  assert.equal(m.hpc, 0);
  assert.equal(m.yield, 0);
});

test('compute: every output is a finite number for extreme slider corners', () => {
  const corners = [
    { points: 1, calls: 1, credited: 1, ma: 1, mb: 1, mc: 1, assisted: 60, rate: 40, tokens: 0.1, price: 1 },
    { points: 40, calls: 120, credited: 120, ma: 80, mb: 80, mc: 80, assisted: 0, rate: 300, tokens: 10, price: 30 }
  ];
  for (const c of corners) {
    const m = calc.compute(c);
    for (const [k, v] of Object.entries(m)) {
      assert.ok(Number.isFinite(v), `${k} is not finite for ${JSON.stringify(c)}`);
    }
  }
});