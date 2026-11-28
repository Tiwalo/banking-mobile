# M3-02 — Tiwalo Customer Transaction Activity

**Status** Unavailable states implemented. Customer transaction integration is blocked on `banking-core-api`.

**Branch and base** `feat/mobile-account-balances` at `df66c5e`, with M3-01 working-tree changes as the account detail prerequisite.

## Goal and acceptance criteria

Signed-in customers see “Activity unavailable” in the Activity tab and below the successfully loaded owned-account summary. Both surfaces explain that transaction history is unavailable in this app. The Activity screen makes no banking reads, and account detail retains its existing loading and error states. Home retains its existing availability message. The simulation disclosure stays visible.

## Prerequisites and decisions

The vendored OpenAPI 3.1.1 contract, API v1.1.0 at `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1`, matches the SHA-256 in the pin. The local backend checkout and its `origin/main` contract expose owned-account reads and known posted transfer receipt lookup for the initiating source owner. Customer and account history, activity pagination, filters, and general detail are absent. Deployment availability was not tested. [Contract pin](../api/openapi/pin.json) · [Backend gap register](../docs/contracts/BACKEND_MVP_ALIGNMENT.md#m3-02-customer-transaction-activity)

## Implementation and safety

- Reuse the existing feedback component and protected layouts. Show a static unavailable state without a retry action or transaction controls. Keep receipt lookup and all money-moving commands outside this feature.
- Once the backend publishes a new immutable contract and proves it on a synthetic deployment, add validated read-only operations through the existing adapter and session-scoped queries. Require owner-scoped history, account scoping, stable row identity and ordering, bounded pagination, and authorized direction, display fields, and statuses. Enable only contracted filters and details.
- For that integration, use a native `FlatList` with stable backend keys and the existing transaction row, badge, and money components. Preserve exact PHP strings. Append server-ordered pages through a Load more action and restart at page one on refresh or filter changes. Show empty only after a successful empty response. Preserve rows on a recoverable later-page failure, clear affected data on denial, and cancel reads and discard activity on session changes. Keep full identifiers out of URLs and logs.

## Verification

- Run lint, typecheck, contract drift, and focused Jest tests. Verify unavailable copy, the simulation disclosure, zero banking reads from Activity, and account-detail visibility only after a successful read.
- On approved Android and iOS development builds, check both surfaces at small screen sizes and large text with TalkBack and VoiceOver. Record OS and build evidence.
- Before enabling a future integration, verify incoming and outgoing rows, exact formatting, status labels, pagination and duplicate request handling, supported filters, empty and error states, authorized details, cross-account denial, and session switch isolation with two synthetic customers. Record deployment and device evidence and require independent review.

## Implementation record

- Reused one unavailable-state component in the Activity tab and the successful owned-account detail. Added navigation regression coverage and recorded the required backend capabilities in the gap register.
- Lint, TypeScript, contract drift, and `git diff --check` passed. The four focused Jest suites passed all 68 tests. Native accessibility checks are pending because this Windows session has no accessible Android device tooling or iOS simulator.

## Review disposition

- Review of the working tree against `df66c5e` found no confirmed implementation defects. No application changes were required. The fallback passed source review, lint, TypeScript, contract drift, `git diff --check`, and a separate review run of 72 tests across four focused Jest suites.
- Android accessibility passed per the user's report on 2026-11-29. The reported checks covered the Activity tab and owned-account detail with TalkBack, small-screen layout, and large text. Device model, Android version, build ID, and commit were not supplied.
- Native acceptance remains open pending iOS small-screen, large-text, focus order, and VoiceOver checks. The review withheld a merge recommendation pending native acceptance.
- Live activity remains blocked until `banking-core-api` publishes an immutable history contract and verifies it on a synthetic deployment. Owner-scoped visibility, incoming and outgoing rows, exact transaction amounts, pagination, filters, native list behavior, and row status accessibility remain unverified. See the [backend gap register](../docs/contracts/BACKEND_MVP_ALIGNMENT.md#m3-02-customer-transaction-activity).
