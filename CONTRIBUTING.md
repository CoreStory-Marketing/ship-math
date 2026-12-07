# Contributing to Ship Math

This public repository is a sanitized source snapshot, not the production deployment repository. Contributions here do not publish a website. There is no project-wide open-source license grant; read [Provenance and rights](README.md#provenance-and-rights) and preserve all scoped third-party notices. Submit only material you have the right to contribute.

## Choose a scope

- Existing explainer/calculator: `src/pages/`, with tests in `test/`.
- [Growth-flow prototype](prototypes/growth-flow/README.md): two standalone entry variants, local calculator/share behavior, public rule citations and pinned local brand assets. Keep prototype changes under `prototypes/growth-flow/` unless documentation needs updating.

Good starting points are reproducible calculator edge cases, clearer assumptions, accessibility, mobile layout and citation accuracy. Discuss larger product, analytics or dependency changes before implementing them.

## Set up and check

Use Node.js 22+ and Python 3 for local preview. No npm dependencies or credentials are needed for these checks. From a cloned checkout:

```sh
# Existing site tests
node --test test/*.test.js

# Prototype tests and disposable build
cd prototypes/growth-flow
node --test test/*.test.mjs
node scripts/brand.mjs --check
node scripts/build.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8765/ and http://127.0.0.1:8765/proof-first.html. Serve only `site/`, not the checkout root. Stop the preview with Ctrl-C. See the [root README](README.md#preview-and-test) for existing-site preview and packaging commands.

Add a failing regression before changing behavior, then run both relevant suites. For UI changes, check both variants at desktop and narrow mobile widths, keyboard focus/Escape, invalid and negative estimates, zero costs and clipboard failure. Include commands/results and screenshots where helpful. Simulated DOM tests are not real-browser or accessibility certification.

## Send a focused contribution

1. Check [existing issues](https://github.com/CoreStory-Marketing/ship-math/issues) and pull requests for related work.
2. Fork the repository and create a descriptive branch; do not push directly to `main`.
3. Keep the patch focused and explain the problem, proposed change, limitations and tests.
4. Open a pull request targeting `main`. Link any related issue and distinguish executed checks from untested behavior. A pull request is not deployment approval.

For a bug, [open an issue](https://github.com/CoreStory-Marketing/ship-math/issues/new) with reproduction steps, expected/actual behavior, browser/Node version and sanitized example inputs. Do not include credentials, private source, customer/ticket data or internal operational details in public issues, logs or screenshots.

## Preserve these contracts

- Keep modeled time value separate from realized savings, net ROI and performance claims.
- Preserve exact pinned source citations and scope exceptions, including the non-bank-statement processed-payment branch and its earlier guard.
- Keep prototype inputs in tab memory. Do not add trackers, remote dependencies, form serialization, storage, ingestion or automatic sharing.
- Preserve the official logo, font notices and brand-manifest hashes. Asset updates need explicit provenance and rights review; a manifest edit alone is not verification.
- Do not commit generated `site/`, dependencies, secrets, deployment receipts or infrastructure configuration. Do not import private repository history.
- Keep existing licenses/notices and the disabled analytics defaults intact. Production configuration and publication are outside this contribution workflow.
