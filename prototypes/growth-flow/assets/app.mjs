import { calculate } from './calculator.mjs';
import { estimateText, corestoryText } from './share.mjs';

export function mount(doc, browser) {
  const get = id => doc.getElementById(id);
  const fields = ['manual', 'assisted', 'rate', 'model', 'other'];
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const hours = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3, signDisplay: 'exceptZero' });
  let current;
  let returnFocus;
  function update() {
    current = calculate(Object.fromEntries(fields.map(id => [id, get(id).value])));
    for (const id of fields) {
      get(id).setAttribute('aria-invalid', String(Boolean(current.errors?.[id])));
      get(id + '-error').textContent = current.errors?.[id] || '';
    }
    get('result').hidden = !current.ok;
    get('validation').hidden = current.ok;
    get('share-estimate').disabled = !current.ok;
    if (!current.ok) {
      get('validation').textContent = current.errors.form || 'Check the highlighted fields. Enter a finite number of zero or more in every field.';
      for (const id of ['saved', 'time-value', 'costs', 'net']) get(id).textContent = '—';
      return;
    }
    get('validation').textContent = '';
    get('saved').textContent = hours.format(current.saved);
    get('time-value').textContent = money.format(current.timeValue);
    get('costs').textContent = money.format(current.costs);
    get('net').textContent = money.format(current.net);
    get('time-note').textContent = current.saved < 0 ? 'More assisted time than manual time in this estimate.' : 'Manual hours minus assisted hours. Modeled, not measured.';
  }
  function openPreview(text) {
    returnFocus = doc.activeElement;
    get('share-text').value = text;
    get('copy-status').textContent = 'Or select the text and copy it yourself.';
    get('share-dialog').showModal();
    get('close-share').focus();
  }
  get('estimate-form').addEventListener('input', update);
  get('estimate-form').addEventListener('submit', event => {
    event.preventDefault();
    update();
    if (!current.ok) get(fields.find(id => current.errors[id]) || 'manual').focus();
  });
  get('share-estimate').addEventListener('click', () => {
    update();
    if (current.ok) openPreview(estimateText(current.values));
  });
  get('share-corestory').disabled = false;
  get('share-corestory').addEventListener('click', () => openPreview(corestoryText()));
  get('close-share').addEventListener('click', () => get('share-dialog').close());
  get('share-dialog').addEventListener('close', () => returnFocus?.focus());
  get('copy-share').addEventListener('click', async () => {
    try {
      if (!browser.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await browser.clipboard.writeText(get('share-text').value);
      get('copy-status').textContent = 'Copied. Paste it where you choose; nothing has been sent.';
    } catch {
      get('share-text').focus();
      get('share-text').select();
      get('copy-status').textContent = 'Clipboard is not available. The text is selected; use your device’s Copy command.';
    }
  });
  update();
}
if (typeof document !== 'undefined') mount(document, navigator);
