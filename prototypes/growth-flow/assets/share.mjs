import { calculate } from './calculator.mjs';
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export function estimateText(input) {
  const r = calculate(input);
  if (!r.ok) throw new Error('A valid estimate is required.');
  const v = r.values;
  return `Ship Math · Review prototype\nIllustrative one-ticket estimate (USD)\n\nInputs\nManual work: ${v.manual} hours\nAI-assisted work: ${v.assisted} hours\nHourly time value: ${money.format(v.rate)}\nModel spend: ${money.format(v.model)}\nOther costs: ${money.format(v.other)}\n\nModeled results\nTime saved: ${r.saved} hours\nEstimated time value: ${money.format(r.timeValue)}\nIncluded costs: ${money.format(r.costs)}\nModeled net value: ${money.format(r.net)}\n\nAssumptions and limitations\nAssumes equal scope and quality. Include review, setup and rework in assisted hours. Time value = (manual hours − assisted hours) × hourly rate. Modeled net value = time value − model spend − other costs. Estimates are not realized cash savings or a promise of results. Unentered costs are excluded; the defaults are illustrative, not a CoreStory benchmark.\n\nStatic next-step link: https://get.corestory.ai/\nNo inputs are embedded in this link. Values remain browser-only until you explicitly copy and share this text.`;
}
export function corestoryText() {
  return `Take a look at CoreStory: https://get.corestory.ai/\n\nA public source-backed example: https://corestory.ai/codebases/idempiere\n\nProposed first task: Find a business rule and show me the code that implements it.\nStart with a small repository, check the answer against its source, then connect your agent as a proposed success milestone.\n\nRuns locally. Bring your own model key; provider charges may apply. Windows: CLI only; desktop forthcoming.\n\nShared from a review prototype, not a product demonstration or performance guarantee.`;
}
