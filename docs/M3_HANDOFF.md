# M3 milestone handoff

**Status: NOT COMPLETE.** The M3-01 account and balance implementation and M3-02 transaction activity fallback are present on `feat/mobile-account-balances` as working-tree changes based on `df66c5e`. They are not committed. M3-01 has Android and local ledger reconciliation evidence. M3-02 has Android accessibility reported passed. Both features still have iOS acceptance pending, so the milestone acceptance criteria are not all satisfied.

## Scope and decisions

- M3-01 implements owner-scoped account paging and detail, exact backend balance display gated by verified deployment configuration, refresh and failure handling, and session-bound selection. The approved balance decision is [ADR 0005](adr/0005-customer-account-display.md).
- M3-02 implements the explicit unavailable state on Activity and successful account detail. It deliberately does not show uncontracted transactions.
- Both features use OpenAPI 3.1.1, API 1.1.0, pinned to banking-core-api revision `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1`, SHA-256 `b3247ef65918185e10281d1162407a0cb9d623a4da62ebcbc8ef89bdde16bb49`.
- The backend contract has no customer or account history, transaction pagination, history filters, or general transaction detail. M3-02 live transaction presentation remains blocked on a new immutable contract and verified synthetic deployment. Details are in [backend alignment](contracts/BACKEND_MVP_ALIGNMENT.md#m3-02-customer-transaction-activity).

## Verification record

- M3-01 reports lint, TypeScript, contract drift, and 168 tests across 11 suites passed. Its access-denial correction reports lint, typecheck, contract drift, whitespace checks, 22 focused tests, and direct synthetic-response checks passed. Android account checklist and local B3 reconciliation are reported passed. Device/build metadata is incomplete. Full Jest and focused Router reruns were stopped after producing no suite results.
- M3-02 reports lint, TypeScript, contract drift, whitespace checks, and 72 tests across four focused suites passed. Review found no confirmed implementation defects. Android TalkBack checks for Activity and account detail, small screen, and large text were reported passed on 2026-11-29. Device/build metadata was not supplied.
- iOS small-screen, large-text, focus-order, and VoiceOver acceptance is pending for both features. No iOS device evidence is recorded.
- Contract compatibility was checked against the pinned artifact. Deployment availability for transaction history is unverified because the endpoint does not exist in the pinned contract.

## Outstanding gates and next milestone prerequisites

1. Complete iOS M3-01 and M3-02 verification and record device model, OS, build, commit, and sanitized results.
2. Obtain review of the combined milestone diff and satisfy any required review findings. M3-02 review found no confirmed defects but withheld merge recommendation pending iOS acceptance. No separate M3-01 independent review result is recorded here.
3. Keep live Activity disabled until backend history capabilities, immutable contract revision, and synthetic deployment evidence exist. Incoming/outgoing presentation, exact transaction amounts, paging, filters, list behavior, statuses, and owner isolation cannot yet be accepted.
4. M4 internal transfers require B4 backend support and a newly approved transfer plan. The plan must cover actor-bound idempotency, durable unresolved-outcome recovery, same-key replay, definite declines, and lost-response tests before live integration.

## Proposed commit

`feat(mobile): add owned account balances and activity availability state`

Adds owner-scoped account list and detail with ledger-backed exact balance display, refresh and access-denial handling. Shows an explicit Activity unavailable state until backend history is contracted. Records M3 verification and unresolved platform/backend gates.

## Proposed pull request

**Title** `feat(mobile): add M3 owned accounts and activity fallback`

**Description**

Implements M3-01 owned account browsing and account detail with backend-authoritative balance display, plus the M3-02 unavailable Activity state. The approved account display decision is recorded in ADR 0005. Transaction history remains unavailable because the pinned backend contract provides no customer history endpoint.

Verification reported: lint, TypeScript, contract drift, and focused Jest suites pass. Android account and accessibility checks and local B3 reconciliation are reported passed. iOS accessibility and layout checks remain pending. Device/build evidence is incomplete. Live transaction history remains blocked on backend contract and synthetic deployment support. The milestone is not complete until required iOS acceptance and review gates pass.
