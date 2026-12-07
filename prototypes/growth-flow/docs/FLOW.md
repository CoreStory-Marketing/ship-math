# Flow rationale and public evidence

## Hypothesis, not a result

A useful one-ticket estimate may earn attention; a concrete public business rule invites inspection; a modest first-task checklist offers a next step. This is a design hypothesis, not a measured conversion or performance result. There are no trackers or fabricated counts.

Estimate-first is the default; evidence-first is the alternative. Both contain identical calculator, proof and try/share sections using the same ES modules and CSS. Their native controls are not a simulated CoreStory product session.

## Public evidence

1. **CoreStory iDempiere example:** https://corestory.ai/codebases/idempiere supports the concrete public rule example, not generalized accuracy or benchmark claims.
2. **Pinned source and branch scope:** https://github.com/idempiere/idempiere/blob/75ad26081a1745ab64831567861ad8f9f6f78d36/org.adempiere.base/src/org/compiere/model/MPayment.java#L2644-L2657 . The paraphrase is: “For a payment that reaches the processed-payment branch without a bank-statement link, a closed accounting period selects reverse-accrual; otherwise it selects reverse-correct.” The earlier bank-statement guard at https://github.com/idempiere/idempiere/blob/75ad26081a1745ab64831567861ad8f9f6f78d36/org.adempiere.base/src/org/compiere/model/MPayment.java#L2614-L2616 selects reverse-correct before the period check. Earlier validation and status checks can reject voiding. This is not an unconditional description of the whole function. No code excerpt is copied.
3. **Download:** https://get.corestory.ai/ is an external next step. The checklist is proposed work, not proof of completed setup or agent connection. Local use requires a model key; provider charges may apply. Windows CLI-only wording must be rechecked against onboarding when changed.
4. **Brand provenance:** `CoreStory/brand` commit `d74fb4ec3fbb860f57d3af335110cf701cf2aaab`. Required CSS/logo/fonts and notices are unchanged and hash-pinned. This is an exact revision pin, not a claim about the latest release. See [notices](../THIRD-PARTY-NOTICES.md).
5. **Calculator:** the defaults are illustrative assumptions. No empirical savings dataset, CoreStory benchmark or realized financial result supports them.

## Boundaries to preserve

- Include setup, review and rework within assisted time. Unentered costs are excluded; negative outcomes stay visible; zero costs do not create a ratio.
- No personal-data fields, storage or URL input state. No automatic clipboard writes or sends. Share text retains input assumptions, limitations and a clearly labeled static download link.
- Native dialog focus containment and Escape depend on browser support; the handler restores trigger focus on close and offers selectable text after clipboard denial. Test these in a real browser when changing the UI.
- CSP blocks connections, forms, remote styles and scripts. Explicit external navigation remains possible. Robots and noindex are not access control.
- “Find a business rule and show me the code that implements it” is a suggested first task, not an accuracy guarantee. Agent connection is a proposed milestone.
- Unused component bundles are excluded from source and output; semantic HTML uses canonical tokens without their React or remote-font dependencies.
- Only generated `site/` is intended for serving. Contribution documentation and tests remain source-only. No deployment integration is included in this prototype.

## Review questions

1. Does estimate-first offer enough utility before introducing CoreStory, or should evidence lead?
2. Is the accounting rule concrete and correctly scoped without implying guaranteed accuracy?
3. Is the transition from modeled work to better code context clear without claiming attribution?
4. Does the first-task checklist match current onboarding on each platform?
5. Is sharing CoreStory more useful than forwarding an estimate? Preserve preview-before-copy either way.
6. Are both variants usable on narrow screens, with keyboard navigation and clipboard denial?

Automated tests cover pure logic, harnessed handlers, static contracts, hashes and packaging. Report browser checks separately; automated source tests do not prove accessibility, conversion impact or deployment behavior.
