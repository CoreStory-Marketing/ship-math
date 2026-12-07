import test from 'node:test';
import assert from 'node:assert/strict';
const { calculate } = await import('../assets/calculator.mjs').catch(() => ({}));
const defaults = { manual: 24, assisted: 6, rate: 120, model: 16.8, other: 0 };
test('one ticket models time and costs, not realized savings', () => {
  assert.equal(typeof calculate, 'function', 'calculator is implemented');
  assert.deepEqual(calculate(defaults), { ok: true, values: defaults, saved: 18, timeValue: 2160, costs: 16.8, net: 2143.2 });
});
test('negative time differences remain signed; zero costs have no ratio', () => {
  const result = calculate({ ...defaults, manual: 2, assisted: 6, model: 0 });
  assert.equal(result.saved, -4);
  assert.equal(result.net, -480);
  assert.equal(result.costs, 0);
  assert.equal('ratio' in result, false);
});
test('numeric strings normalize, including decimal values', () => {
  assert.deepEqual(calculate({ manual: '24', assisted: '6', rate: '120', model: '16.8', other: '0' }), calculate(defaults));
});
test('empty, negative, nonfinite and malformed fields reject all results', () => {
  for (const field of Object.keys(defaults)) {
    for (const bad of ['', ' ', -1, NaN, Infinity, '-Infinity', 'abc', null, undefined, true, [], '0x10']) {
      const result = calculate({ ...defaults, [field]: bad });
      assert.equal(result.ok, false, `${field}: ${String(bad)}`);
      assert.ok(result.errors[field]);
      assert.equal('net' in result, false);
    }
  }
});
test('overflow is validation, never Infinity in results', () => {
  const result = calculate({ ...defaults, manual: 1e308, rate: 1e308 });
  assert.equal(result.ok, false);
  assert.ok(result.errors.form);
});
