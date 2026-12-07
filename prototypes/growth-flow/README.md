# Ship Math → CoreStory growth-flow prototype

A dependency-free HTML/CSS/ES-module experiment: estimate one ticket, inspect a public source-backed business rule, then try CoreStory or preview text to share. This is a review prototype, not the production Ship Math site or a measured conversion result. It has no analytics, accounts, ingestion, storage or automatic sharing.

## Run locally

Requires Node.js 22+ and Python 3 for the optional server. From the repository root:

```sh
cd prototypes/growth-flow
node --test test/*.test.mjs
node scripts/brand.mjs --check
node scripts/build.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8765/ (estimate-first) or http://127.0.0.1:8765/proof-first.html (evidence-first). Use HTTP, not file://, for ES modules. Stop the server with Ctrl-C. No npm install, credentials or access to another repository is required.

**Serve only the generated `site/` directory, not the checkout root.** The allowlisted build replaces this disposable directory and excludes documentation, tests, tooling and the brand manifest. Do not commit `site/`. Building or contributing does not deploy any site. `noindex` and robots exclusions are crawler guidance, not authentication.

## What to compare

- **Estimate-first (`index.html`):** calculator → public rule proof → download/team share. The default entry gives immediate utility without claiming CoreStory caused the modeled result.
- **Evidence-first (`proof-first.html`):** the same proof, calculator and try/share blocks, with proof first for skeptical technical readers.

Both use the Control Room / Builder dark expression, official logo, pinned tokens and local fonts. The sections and calculations are shared; differences should remain in ordering and introductory copy, not in the evidence or model.

## Model and privacy boundaries

Defaults are illustrative: 24 manual hours, 6 assisted hours, USD 120/hour, USD 16.80 model spend and zero other costs. Signed time saved = manual − assisted hours. Estimated time value = time saved × hourly rate. Modeled net value subtracts entered model and other costs. These are not realized cash savings, net ROI, a CoreStory benchmark or a promise of results.

Every numeric field requires a finite nonnegative value; optional other costs means retaining zero, not leaving the field empty. Overflow invalidates results. Negative outcomes remain visible and zero costs do not produce a ratio.

Inputs stay in tab memory, with no URL ingestion, cookies or browser storage. Reloading or switching variants resets them. Sharing opens a preview dialog; only an explicit **Copy text** click accesses the clipboard. Failure leaves selectable text. The static next-step link is the download URL, never an encoded estimate. No third-party assets load automatically; explicit external navigation leaves the prototype.

## Brand provenance and rights

`brand-manifest.json` pins ten required files from `CoreStory/brand` commit `d74fb4ec3fbb860f57d3af335110cf701cf2aaab`: generated tokens, the unchanged official logo, six fonts and two font notices. `node scripts/brand.mjs --check` verifies their SHA-256 hashes offline. Optional `--source /path/to/brand-checkout` verifies pinned Git blobs when that source is available; it is not needed to contribute. The unused React/remote-font component bundles are intentionally absent. Tokens retain their original relative local-font paths.

See [brand and font notices](THIRD-PARTY-NOTICES.md) and the [repository rights statement](../../README.md#provenance-and-rights). Publication grants no new project-wide or trademark license. Keep the official assets and their notices intact.

## Contribute and verify

Read [CONTRIBUTING.md](../../CONTRIBUTING.md). Useful contributions include clarity, keyboard access, responsive layout, calculator edge cases and source-citation accuracy. Add a failing regression before behavior changes, preserve both variants' section parity, and run the complete tests, brand check and build above. Do not add tracking, remote dependencies, storage, form serialization, ingestion or unsupported performance claims.

Tests exercise real calculation/share functions, UI handlers with a minimal DOM harness, static contracts, brand hashes and packaging. They are not browser accessibility certification. For UI changes, also check desktop and 390px layouts, keyboard Tab/Shift-Tab/Escape/focus return, invalid/negative/zero inputs, clipboard success/denial, local fonts, contrast, overflow and network requests on load. Report exactly what you tested.

See [flow rationale and public evidence](docs/FLOW.md) for the rule's scope and review questions.
