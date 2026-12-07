'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../src/pages/analytics-config.js');
test('G1: shipped Google route stays disabled until enhanced-measurement contract is verified', () => {
  assert.equal(config.resolveGa4().enabled, false);
  assert.equal(config.resolveGa4().reason, 'enhanced_measurement_unverified');
  assert.equal(config.GA4_MEASUREMENT_ID, 'G-HZ5QPD3M31', 'hold preserves intended destination');
});