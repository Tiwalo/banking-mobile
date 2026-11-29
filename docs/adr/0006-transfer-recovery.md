# ADR 0006 — Secure transfer recovery and explicit submission

**Status** Accepted for M4-02 implementation.

## Context

B4 commits the transfer outcome and idempotency claim atomically. A dropped response can hide a committed transfer. B4 provides an initiator-owned receipt read by known transfer ID and replays a matching request under the original key. The Expo Android fetch path uses a repeatable request body and inherits connection retry behavior.

## Decisions

- Permit one unresolved transfer per admitted actor and environment on this device. Bind recovery to the exact issuer, subject, approved API base and native client. Keep one versioned device-only SecureStore record and a separate armed guard, independent of the credential vault. Persist both before dispatch. Use an attempt-key fingerprint to match the guard to a durable terminal record before guard cleanup. Keep unresolved recovery until definitive evidence arrives. Strip the replay key and payload from a completed record.
- Require a fresh explicit action for each transfer POST. Use an app-local Expo module with a non-repeating request body, no automatic redirect or authentication follow-up, and a bounded cancellable request. Android also disables connection retries. Use the existing session wrapper for reads only. The native module neither refreshes credentials nor waits for reconnection.
- Treat timeouts, interrupted submissions, and unverifiable responses as unresolved. Only a verified known-ID receipt or explicit same-key and same-payload replay can resolve them. A stored business decline stays definitive. Preserve contradictory key use for investigation. Authoritative balances always come from the backend.
- Gate integrated transfers to the exact verified synthetic API base. Keep the same ledger and actor mapping behind that base while recovery is outstanding. Pause new commands and replays with the build-time pause switch while retaining the actor’s recovery and verified known-receipt reads.

## Consequences

Native development builds are required for Android and iOS verification. Detectable loss or corruption blocks sending. After complete local erasure or on another device, B4 has no customer-facing lookup that can reconstruct the prior request, key, or outcome. The original device’s sealed recovery evidence cannot be transferred to another actor or environment. The backend owner retains responsibility for investigating unresolved conflicts.
