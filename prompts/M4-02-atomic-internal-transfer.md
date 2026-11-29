# M4-02 — Atomic internal transfers, receipts, and safe recovery

**Status** Implementation in the mobile branch. Live enablement awaits verification.

**Branch and base** `feat/mobile-internal-transfers` from `b94ed11fb67d8c955e7f403b88dc510f268c9162`, with the existing M4-01 changes.

## Goal and acceptance criteria

An admitted synthetic customer can review and explicitly submit an internal PHP transfer, see the confirmed outcome, and open the initiator’s receipt. A lost response preserves one actor-bound, unresolved attempt across termination and reauthentication. The customer can check a known receipt or explicitly replay the same key and payload. A separate payment needs a fresh review and key after the original is resolved.

## Prerequisites and decisions

- Keep OpenAPI 3.1.1/API 1.1.0 pinned to banking-core-api revision `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1` and SHA-256 `b3247ef65918185e10281d1162407a0cb9d623a4da62ebcbc8ef89bdde16bb49`. B4’s transfer operations and schemas match the mobile pin. [Pinned artifact](../api/openapi/banking-v1.yaml)
- Use the existing authenticated session, customer query client, M4-01 form, and contract tooling. One unresolved intent per actor and environment. Use device-only SecureStore with an independent guard and an app-local native transport for transfer POSTs. [Contract ADR](../docs/adr/0003-banking-api-contract.md) · [Identity ADR](../docs/adr/0004-native-identity.md) · [Recovery ADR](../docs/adr/0006-transfer-recovery.md)
- Enable only on an approved synthetic deployment with stable actor mapping and ledger continuity, `transfers:create` and `transfers:read` roles, and verified native and ingress single-transmission behavior. Customer history and external transfers remain outside M4-02.

## Transfer and recovery

1. On explicit confirmation, freeze the exact four reviewed fields, acquire the submission lock, and store the cryptographically random key and canonical payload before the command. Keep exact positive decimal-string centavos through the signed-long maximum and preserve the opaque reference verbatim.
2. Accept a matching validated `201 POSTED` with matching Location. An authorized replay returns the original receipt, status, and Location, or the original stored `422` business decline. Verify a known receipt through the initiator-only GET. Reject conflicting receipt identifiers as unverifiable.
3. Preserve `503 TRANSFER_BUSY` as a distinct unresolved state. Keep timeout, interrupted submission, and unverifiable evidence unresolved. Preserve and block on `409 IDEMPOTENCY_CONFLICT`. Later authorization failures leave prior ambiguous outcomes open.
4. Restore without sending after restart, expiry, reconnect, sign-in, or foreground. Expose a user-initiated GET or same-key replay. Fail closed on detectable storage loss. Clear in-memory customer material and credentials on logout and switch. Retain sealed unresolved recovery for the original actor and environment.
5. Render confirmed receipts through a protected static detail route. Refresh server account reads after a confirmed posting. Keep ledger amounts, declines, receipt evidence, and ownership under backend authority.

## Verification and release

Run the contract drift check, lint, typecheck and Jest. Use the [confirmed transfer](../.eas/qa-flows/internal-transfer.md), [lost response](../.eas/qa-flows/transfer-timeout.md), and [session expiry](../.eas/qa-flows/session-expiration.md) flows on Android and iOS development builds against the authorized synthetic deployment. Capture native and ingress counts for disconnects, redirects, and retry-eligible responses. Use backend evidence for one transfer, one balanced journal, one posting audit, and exact ledger deltas after explicit recovery. Obtain independent financial and security reviews and human enablement approval.

Pause POSTs with `EXPO_PUBLIC_B4_PAUSE_POST=1` on a rebuilt binary while maintaining known-ID reads on the verified API. Keep recovery records through rollback. [Recovery ADR](../docs/adr/0006-transfer-recovery.md)

## Implementation record

- Added the scoped attempt, draft, storage and native adapter under `src/transfers`, the B4 response mapper and POST in `src/api`, and the native command module under `modules/tiwalo-transfer-post`. Wired Send, Home, receipt navigation and authenticated session lifecycle. Reused the draft and review UI in the existing development preview, with fixture code excluded from the production bundle.
- Added attempt and adapter tests in `tests/transfer-attempt.test.ts` and `tests/transfer-api.test.ts`. Extended account and receipt adapter, session and navigation tests to cover the integrated Send entry points, same-actor recovery and receipt access.
- `npm run lint`, `npm run typecheck`, `npm run contract:check` and `git diff --check` passed. `npm test -- --runInBand` passed all 238 tests across 15 suites.
- The offline Android production JavaScript export contained the Send fallback and excluded the preview scenario, sample receipt, synthetic problem and fixture receipt markers. The local `:tiwalo-transfer-post:compileDebugKotlin` task passed. Expo autolinking resolved both native module registrations.
- Independent financial and security source reviews rechecked their findings after fixes. Android device acceptance is blocked because no device was attached. iOS native acceptance is blocked in this Windows workspace. No runtime B4 deployment, ingress transmission count, or synthetic ledger evidence was collected. The B4 enablement setting remains unset, and release acceptance is open.
