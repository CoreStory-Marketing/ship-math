import test from 'node:test';
import assert from 'node:assert/strict';
const { mount } = await import('../assets/app.mjs').catch(() => ({}));
function harness(clipboard) {
  const nodes = new Map();
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', hidden: false, disabled: false, attrs: {}, events: {},
      addEventListener(type, fn) { this.events[type] = fn; },
      setAttribute(key, value) { this.attrs[key] = value; },
      focus() { document.activeElement = this; },
      select() { this.selected = true; },
      showModal() { this.open = true; },
      close() { this.open = false; this.events.close?.(); },
    });
    return nodes.get(id);
  }
  const document = { getElementById: node, activeElement: null };
  for (const [key, value] of Object.entries({manual:'24',assisted:'6',rate:'120',model:'16.8',other:'0'})) node(key).value = value;
  mount(document, { clipboard });
  return { node, document };
}
test('UI initializes the defaults, then invalid input clears and disables sharing', () => {
  assert.equal(typeof mount, 'function');
  const { node } = harness();
  assert.equal(node('saved').textContent, '+18');
  assert.equal(node('net').textContent, '$2,143.20');
  node('manual').value = '';
  node('estimate-form').events.input();
  assert.equal(node('result').hidden, true);
  assert.equal(node('share-estimate').disabled, true);
  assert.equal(node('manual').attrs['aria-invalid'], 'true');
  assert.ok(node('manual-error').textContent);
});
test('submit focuses invalid field; signed negative result recovers', () => {
  assert.equal(typeof mount, 'function');
  const { node, document } = harness();
  node('manual').value = '-1';
  let prevented = false;
  node('estimate-form').events.submit({preventDefault(){prevented=true;}});
  assert.ok(prevented);
  assert.equal(document.activeElement, node('manual'));
  node('manual').value = '2';
  node('estimate-form').events.input();
  assert.equal(node('saved').textContent, '-4');
  assert.equal(node('net').textContent, '-$496.80');
  assert.equal(node('result').hidden, false);
  assert.equal(node('share-estimate').disabled, false);
});
test('share opens preview without copying; explicit copy and close restore focus', async () => {
  assert.equal(typeof mount, 'function');
  const writes = [];
  const { node, document } = harness({writeText: async text => writes.push(text)});
  node('share-estimate').focus();
  node('share-estimate').events.click();
  assert.equal(node('share-dialog').open, true);
  assert.equal(writes.length, 0);
  assert.match(node('share-text').value, /Assumptions and limitations/);
  await node('copy-share').events.click();
  assert.equal(writes.length, 1);
  assert.match(node('copy-status').textContent, /Copied/);
  node('close-share').events.click();
  assert.equal(document.activeElement, node('share-estimate'));
});
test('CoreStory preview and clipboard failure leave selectable text', async () => {
  assert.equal(typeof mount, 'function');
  const { node, document } = harness({writeText: async () => {throw new Error('blocked');}});
  node('share-corestory').events.click();
  assert.match(node('share-text').value, /Proposed first task/);
  await node('copy-share').events.click();
  assert.match(node('copy-status').textContent, /not available/);
  assert.equal(node('share-text').selected, true);
  assert.equal(document.activeElement, node('share-text'));
});
