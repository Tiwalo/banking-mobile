# M3-01 · Tiwalo Customer Accounts and Ledger-Backed Balances

**Status** Android checklist passed per user report. B3 ledger-to-API reconciliation passed in local Android QA. iOS acceptance pending. **Branch** `feat/mobile-account-balances` from `df66c5e`.

## Goal and prerequisites

Signed-in synthetic customers can browse and refresh their owned PHP deposit accounts and open a protected account detail. The account reads in OpenAPI 3.1.1, API `1.1.0` at `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1`, are owner-scoped and read the backend's `account_posted_balance` view. The exact `availableBalanceMinor` decimal string is the sole balance source. The live balance gate requires deployed ledger evidence. [Contract pin](../api/openapi/pin.json) · [M3 roadmap](../docs/MVP_ROADMAP.md)

## Implementation and safety

- Reuse the shared authenticated 20-account list, cursor paging, generated validation, layout, status badges, and lossless PHP formatter. Present masked references and the three contracted statuses. Home features the first account in server order and keeps its existing account previews.
- Use a protected static detail route with an in-memory selection tied to the current session. Read detail through the existing validated adapter and show the deposit account type, masked suffix, status, currency, and available amount. The UUID stays in session memory and the authenticated GET request.
- Refresh the list from its first page and the detail from its own endpoint. Hide old data after failed refresh and withhold affected data after access denial. Keep previously loaded rows during a page failure and allow explicit retry. Show loading, empty, offline, and unavailable states, and use the existing session recovery flow for expired authorization.
- Use SDK-compatible Expo Network after transport failures to distinguish disconnection from service unavailability. All app-side balance access uses GET. Activity, transfers, and backend changes are outside this feature.

## Verification and rollout

Run deterministic lint, typecheck, contract drift and Jest checks. Verify the deployed B3 balance using the isolated synthetic cases and native Android/iOS dev builds specified in the [account balances QA flow](../.eas/qa-flows/account-balances.md). Record independent read-only review findings and actual checks before delivery. Configure `EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL` after evidence for that deployment. Clearing the setting and rebuilding disables displayed amounts.

## Implementation and verification record

- Implemented the protected Accounts detail route, session-local selection and queries, shared list feedback, and the single-account Home summary. Added navigation, money-display, offline classification, and session-isolation coverage. [Display ADR](../docs/adr/0005-customer-account-display.md)
- Installed `expo-network` 58.0.6. The dependency install exposed a Windows checkout converting the existing SecureStore patch to CRLF. Git now preserves LF for that patch. `npm run postinstall` and the reverse patch check passed.
- `npm run lint -- --no-cache`, `npm run typecheck`, and `npm run contract:check` passed. Jest passed all 168 tests in 11 suites. The contract check verified `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1` and SHA-256 `b3247ef65918185e10281d1162407a0cb9d623a4da62ebcbc8ef89bdde16bb49`.
- The independent review found that the iOS connectivity probe can time out and report disconnection. The implementation bounds that optional probe and preserves the original transport error on timeout. The behavior is covered by a deterministic test.
- At implementation handoff, the verified API setting was unset pending deployed ledger evidence.

## Access-denial review correction

- A `403` from either account endpoint closes customer access through the existing denied-session flow. The session cancels pending reads and clears cached data before credential cleanup. Customer screens require a new successful account admission.
- A detail `404` discards that account from the cached list used by Home and Accounts. It cancels older list requests that could restore the row and preserves the other cached accounts and balances. A subsequent owner-scoped list response can restore the account.
- Regression coverage checks protected navigation after a detail `403`, cache disposal and late replies, and list visibility after a detail `404` and a fresh list refresh.
- Lint, typecheck, contract drift, and `git diff --check` passed. The contract check matched API `1.1.0` at `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1`. Focused Jest passed 22 tests across `tests/auth-session.test.ts` and `tests/dashboard-balances.test.ts`. Direct checks with synthetic responses also passed for both account `403` paths, receipt-only denial, and stale page handling after a detail `404`.
- The full Jest reruns and the focused Expo Router regression run were stopped after they produced no suite results.
- The supplied cache finding is resolved in code.

## Android verification

- **PASS, user-reported on 2026-11-28.** The Android checklist covered balance display and refresh, detail `403` and `404` handling, offline recovery, and account switching.
- Device model, Android version, build ID, backend revision, and sanitized artifacts were unrecorded for the user-reported run.

## Local B3 reconciliation

- Restored the `tiwalo-mobile-qa` database and the Android HTTPS issuer and API on 2026-11-28. The restored API returned the expected `401` for an anonymous account list request. The running backend JAR had SHA-256 `94c3a3308f1330d0f57e3c42314d989e24c6213172083ac36fa64060f3d12e93`.
- Before fixture setup, a read-only PostgreSQL check found migration version 4, two active zero-balance deposits, one active test clearing account, and zero simulated funding journals.
- **PASS on 2026-11-29.** Opened one approved synthetic deposit ending in `e6d5` for the Android QA customer. Before funding, its posted projection and the authorized HTTPS account list and detail all matched `0` centavos. After one committed funding journal, the two PHP entries were one debit and one credit of `9007199254740993` centavos each. The projection and both API amounts matched that value exactly. The API returned decimal strings before and after funding.
