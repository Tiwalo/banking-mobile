# ADR 0005 · Customer account balance display

**Status** Accepted for M3-01.

## Context

The owner-scoped account endpoints expose one available amount per account from the posted ledger projection. The contract has neither a customer-wide total nor a timestamped snapshot across pages. Account detail needs the API UUID while the app's navigation and visible labels need only the masked reference.

## Decision

- Home shows the available balance of the first owned account in server order. Accounts and detail use the same confirmed per-account decimal-string amount. Display is gated to a deployment whose responses have been reconciled against the synthetic ledger.
- Open detail through a static protected route and hold the selected UUID in stack memory for the current authenticated session. Detail reads use the existing session-scoped adapter and server ownership check.
- Use SDK-compatible Expo Network only after an account transport failure. Confirm device disconnection using `isConnected`. Fall back to the original error when connectivity is unknown or the bounded probe times out. This adds the SDK module's Android network-state permissions and requires new native dev builds.

## Verification and rollback

Validate the isolated deployment and native behavior through the [M3-01 account QA flow](../../.eas/qa-flows/account-balances.md). Clear `EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL` and rebuild to disable numeric balances. The selected account and cached data have no storage migration.
