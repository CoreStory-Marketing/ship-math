import test from 'node:test';
import assert from 'node:assert/strict';
const share = await import('../assets/share.mjs').catch(() => ({}));
const values = { manual: 24, assisted: 6, rate: 120, model: 16.8, other: 0 };
test('estimate preview carries inputs, assumptions, limits and a static link', () => {
  assert.equal(typeof share.estimateText, 'function');
  const text = share.estimateText(values);
  for (const part of ['24', '6', '120', '16.80', '0.00', '18', '2,143.20', 'Illustrative', 'not realized cash savings', 'equal scope and quality', 'review', 'rework', 'No inputs are embedded', 'https://get.corestory.ai/']) assert.ok(text.includes(part), part);
  assert.doesNotMatch(text, /\?manual|net ROI/i);
});
test('invalid estimate cannot create misleading share text', () => {
  assert.equal(typeof share.estimateText, 'function');
  assert.throws(() => share.estimateText({ ...values, manual: '' }), /valid/i);
});
test('CoreStory sharing remains a plain proposed first task', () => {
  assert.equal(typeof share.corestoryText, 'function');
  const text = share.corestoryText();
  for (const part of ['https://get.corestory.ai/', 'Bring your own model key', 'provider charges may apply', 'Find a business rule and show me the code that implements it.', 'Proposed', 'https://corestory.ai/codebases/idempiere']) assert.ok(text.includes(part), part);
});
