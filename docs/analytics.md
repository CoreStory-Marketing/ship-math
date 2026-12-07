# Analytics contract and current status

GA4 is disabled in this snapshot. PostHog requires an injected project key and
accepted consent. Neither source tests nor a configured tag prove ingestion.
Fresh, rejected and DNT journeys must load no analytics SDK. Withdrawal must
stop new collection and cancel pending application timers; reacceptance must
not replay events from the declined period. Stored consent and cross-tab
withdrawal require real-browser verification before a release change.

## Provider boundaries

The future Google acceptance requirement is one sanitized page_view per admitted
page load. The dormant implementation currently passes full location.href;
that must be repaired and wire-tested before enablement.
Detailed calculator and CTA events belong to PostHog, not GA4. A shared Google
stream with enhanced measurement enabled does not meet that contract merely
because send_page_view is false. Stream settings and the actual downloaded SDK
must both be tested. Advertising consent remains denied.

The adapter permits these site-native PostHog events:

- shipmath.landing: admitted page open, labeled explainer or calculator.
- shipmath.talk_to_expert_clicked: one conversion-intent event per CTA click;
  not a submitted lead or activated account.
- shipmath.calculator_input_changed: leading bucket plus final settled bucket
  per control after a 400 ms settle period; no raw entered value.
- shipmath.section_reached: bounded explainer section observation.
- shipmath.calculator_started: first intentional calculator input in a document;
  not a provider session count. The flag is set only inside the consent guard.
- shipmath.calculator_result_computed: emitted 700 ms after consented input;
  initial rendering emits no such event. It is not completion or activation.

Shared content.opened and external_source.opened events describe content opens
and outbound navigation. A CTA may also produce these taxonomy events: do not
sum all three as three conversions. Exact emission and property allowlists are
implemented in src/pages/analytics.js and pinned by tests.

## Reporting definitions

Report consented sessions separately from edge estimated visits and requests.
Do not infer people from edge counts. GA4 engaged sessions, if later supported
by the accepted contract, must use the provider metric; a page_view-only
contract may not support useful engagement-time measurement.

Calculator interaction rate: consented calculator sessions with at least one
input-changed event / consented calculator sessions. The present memory-only
PostHog posture does not establish durable cross-page session linkage; use
same-page interaction denominators until session semantics are validated.
CTA click-through: admitted page views with a CTA click / admitted page views,
segmented by page and CTA location, deduplicating taxonomy aliases. Do not label
an event-count ratio a session conversion rate.
Downstream activation requires independently verified destination telemetry
and consent-compatible linkage. It is not presently established. Avoid raw
calculator inputs, identity, URL queries, hashes and unbounded campaign values.
These are reporting/repair requirements, not a claim that the current adapter
fully sanitizes values: it forwards five UTM values without length bounds.
