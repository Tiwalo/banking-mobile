# M4-01 — Send Money Presentation and Confirmation Journey

**Status** Implemented. Native acceptance remains blocked.

**Branch and base** `feat/mobile-internal-transfers` from `b94ed11fb67d8c955e7f403b88dc510f268c9162`.

## Goal and acceptance criteria

The development preview supports source selection, opaque recipient and exact PHP entry, review, explicit confirmation, processing, and a simulated outcome. Only the matching posted result gives access to its sample receipt. Definite declines and unknown outcomes provide distinct accessible guidance. Customer Send shows **Sending is unavailable**.

## Prerequisites and sources

Use the [approved design](../docs/design/TIWALO_MVP_DESIGN_SPEC.md), [API contract ADR](../docs/adr/0003-banking-api-contract.md), [account display ADR](../docs/adr/0005-customer-account-display.md), and [pinned API artifact](../api/openapi/banking-v1.yaml). The pin identifies OpenAPI 3.1.1, API 1.1.0, backend revision `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1`, and SHA-256 `b3247ef65918185e10281d1162407a0cb9d623a4da62ebcbc8ef89bdde16bb49`. The artifact marks internal transfer creation and initiator receipt lookup by known ID available. B4 deployment verification belongs to live integration.

## Decisions and scope

Use the existing gated navigation preview with synthetic accounts and in-memory outcomes. Keep account choices and requests in preview state, and use the existing protected receipt route with a synthetic handle. Reuse approved UI primitives and the contract generator. The scope is internal Tiwalo transfers. External rails, recipient lookup, activity integration, live submission, and durable attempt recovery are outside M4-01.

## Implementation

1. Select an active owned PHP account from the fixture list. Cover loading, empty, read failure, and ineligible accounts. Drop a source selection that loses eligibility.
2. Validate recipient references verbatim, including case and whitespace, through the contracted length and Unicode constraints. Reject exact matches to the source’s own payment reference. Convert positive PHP input with the existing lossless parser through the signed-long maximum.
3. Snapshot the generated `TransferRequest` and render the masked source, exact recipient reference, and peso amount. Editing invalidates the review. Explicit simulation confirmation locks immediately and shows processing until the fixture resolves.
4. Render a sample receipt only from a matching `201 POSTED` outcome. Distinguish contracted `422` declines, known access errors, key conflict, and an unknown result. Preserve unresolved preview state across tabs and clear preview state on exit.
5. Use text and icons for statuses, accessible error summaries and announcements, scalable text, safe areas, and keyboard handling. Retain the established five tabs and receipt back navigation.

## Live submission gate

M4-02 must persist a strong key and the canonical reviewed request securely before POST, bound to the verified actor and environment. Block on persistence failure. Preserve unresolved state across restart and same-actor reauthentication. Recover through a known-ID receipt read or explicit same-key, same-payload replay. Preserve the original definite decline and prevent replacements when recovery data is lost or conflicted. Keep automatic retries, offline queues, and optimistic balances out of the submission flow. Live enablement also requires owner-scoped receipt integration, a verified B4 synthetic deployment, and independent single-posting evidence for duplicate taps and commit-response loss.

## Verification

Run lint, typecheck, contract drift checks, and Jest. Cover amount boundaries, opaque reference preservation, source eligibility, edit and re-review, double confirm, outcome classification, receipt routing, and preview isolation. Exercise Android and iOS small screens, large text, keyboard, reduced motion, TalkBack or VoiceOver, and receipt navigation where devices are available. Obtain independent security/privacy and financial correctness/accessibility reviews. Record device, OS, build, actual sanitized results, and any blockers.

## Implementation record

- Added the preview journey and state under `src/dev`, gated Send and receipt routing in the customer stack, and reused the native fields, keyboard scrolling, and receipt card. Extended the generated validators for recipient references and transfer requests. The contract pin and its vendored artifact stayed at the approved revision.
- The review screen renders whitespace and other potentially invisible characters explicitly, while the exact original reference stays in the reviewed request. Updated the [navigation QA flow](../.eas/qa-flows/app-launch-navigation.md) for review, confirmation, receipt access, and distinct decline and unknown outcomes. Both independent reviewers rechecked their findings after the fixes.
- `npm test -- --runInBand` passed all 210 tests across 13 suites. The new Send model and UI tests cover exact validation, outcome semantics, confirmation locking, and preview state lifetime. The updated navigation suite exercises the receipt screen through the Send result.
- `npm run lint`, `npm run typecheck`, `npm run contract:generate`, `npm run contract:check`, and `git diff --check` passed. An offline production Android JavaScript export with the preview flag set included the customer Send fallback and excluded the M4-01 confirmation, scenario, and receipt fixture markers.
- Native Android verification was **blocked**. The local Pixel 3a emulator ran Android 14, API 34, with Expo Go 58.0.6 and bundled the fixture preview from this working tree. Repeated Android system and System UI responsiveness errors prevented an interaction pass. iOS device and VoiceOver verification are **blocked** because this Windows workspace has no available iOS device or simulator. Native screen-reader, scaling, keyboard, reduced-motion, and back-navigation acceptance remain open.
- M4-02 owns secure recovery and live enablement prerequisites. M4-03 owns verified live receipt presentation. No live financial acceptance evidence was collected for M4-01.
