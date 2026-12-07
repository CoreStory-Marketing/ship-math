export function calculate(input) {
  const values = {};
  const errors = {};
  for (const field of ['manual', 'assisted', 'rate', 'model', 'other']) {
    const raw = input?.[field];
    const validType = typeof raw === 'number' || (typeof raw === 'string' && /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()));
    const value = Number(raw);
    if (!validType || !Number.isFinite(value) || value < 0) errors[field] = 'Enter a finite number of zero or more.';
    else values[field] = value;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const saved = values.manual - values.assisted;
  const timeValue = saved * values.rate;
  const costs = values.model + values.other;
  if (![saved, timeValue, costs, timeValue - costs].every(Number.isFinite)) return { ok: false, errors: { form: 'These numbers are too large. Use smaller values.' } };
  return { ok: true, values, saved, timeValue, costs, net: timeValue - costs };
}
