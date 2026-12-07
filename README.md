# Ship Math

Source for the explainer and calculator at https://ship-math.corestory.ai/.

This is a sanitized source snapshot, not the production deployment repository.
Publishing here does not deploy the website. Internal history, credentials,
provider operations and infrastructure configuration are deliberately excluded.

## Contribute

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and how to send a focused change or reproducible issue. GitHub sign-in is required to submit feedback.

The [growth-flow prototype](prototypes/growth-flow/README.md) is a separate, runnable experiment: a one-ticket estimate, a public source-backed business rule and explicit try/share actions. Compare its estimate-first and evidence-first variants locally. It is not the production site, a product demonstration or a performance benchmark; publishing contributions does not deploy it.

## Preview and test

Use a current Node.js LTS release and Python 3; no npm dependencies are required.

- `node --test test/*.test.js` runs the dependency-free source and packaging tests.
- `bash scripts/serve-static.sh 4173` serves the source on loopback. Open
  http://127.0.0.1:4173/explainer.html or /calculator.html. This simple preview
  does not emulate canonical hosting routes.
- `SHIP_MATH_POSTHOG_KEY='' node scripts/build-pages.js /absolute/path/to/new-output` packages a new
  directory outside this checkout for Cloudflare Pages advanced mode.
- `node scripts/verify-pages.mjs ORIGIN ARTIFACT EVIDENCE_JSON` checks routes,
  headers and byte equality against an explicitly authorized deployment or local
  Pages emulator. It makes network requests; it does not publish.
- Optional: `docker build -t ship-math-local .` and
  `docker run --rm -p 127.0.0.1:8074:8074 ship-math-local` exercise the nginx routes.
  Docker execution is not implied by the Node test results.

The pages also support opening their HTML source directly in a browser.
Google Fonts are external resources. Tests use simulated browser contexts, not
an actual provider SDK; they do not establish live analytics ingestion.

## Analytics status

GA4 is intentionally disabled until a dedicated or otherwise safely scoped
stream and actual-SDK privacy acceptance are verified. Do not simply change the
resolver to return enabled. PostHog is disabled in an ordinary source/build
because the browser project key is a placeholder. Production configuration is
injected by the separately governed publisher; do not commit a real key.
Consent, DNT and withdrawal controls remain in the source.
See [the measurement contract](docs/analytics.md).

## Model limitations

The calculator is a scenario model, not evidence of achieved ROI. Its headline
multiple divides estimated labor-time value by modeled token spend; it is not
net ROI, cash savings or total cost of ownership. Baseline model estimates are
assumptions, not independent measurements. No audience or causal result should
be inferred from this example.

## Provenance and rights

Snapshot derived from CoreStory Ship Math source revision
`6588884f42f02ffc950abc0206a7c2bfd8a24e19`. Public packaging removes internal
comments and operational material, replaces private-runbook assertions with
public contract checks, and preserves browser runtime logic. This snapshot does
not include upstream Git history.

No project-wide open-source license is granted by this publication. CoreStory
source, content and trademarks remain subject to their existing rights.
Third-party code has its own scoped notices in THIRD-PARTY-NOTICES.md.
