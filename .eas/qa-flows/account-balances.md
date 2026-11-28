# M3-01 · Owned accounts and ledger-backed balances

## Environment and fixtures

Use an approved, isolated Spring/PostgreSQL and Keycloak environment with the registered mobile client and the backend compatible with `api/openapi/pin.json`. Prepare three mapped synthetic customers with `accounts:read`. Give A at least 21 deposit accounts, B a separate account, and C an empty list. Include a zero-balance deposit and a funded deposit for A. Make the funded deposit the first account in server order to exercise the Home summary. Use the authorized backend B3 funding procedure and capture the committed balanced journal and posted projection as the expected result.

Verify list and detail against the ledger before setting `EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL` to the exact API base for the approved native dev builds. Use `docs/qa/EXPO_QA_SETUP.md` for device evidence.

## Backend and device cases

1. With A’s authenticated session, request the list and detail through the permitted `/api/v1/accounts` operations. Verify both return the ledger’s exact `availableBalanceMinor` strings. Use a posted amount such as `9007199254740993` and an unfunded balance of `0`. Walk the list using its returned cursor and verify unique owned accounts and omission of `nextCursor` on the final page.
2. With B’s session, repeat the list and check that it exposes B’s accounts only. Request A’s funded detail and an unknown account and verify both return `404 NOT_FOUND`. Reuse A’s cursor with B’s session and verify `400 INVALID_REQUEST`. With C’s session, verify `200` with an empty list.
3. On each native build, sign in as A. Match Home’s labeled single-account balance and the Accounts and detail displays to the verified responses. Confirm `₱90,071,992,547,409.93` for the example above and `₱0.00` for the unfunded deposit. Verify masked references, status text and icons, and navigation back to Accounts. Exercise large text, VoiceOver or TalkBack, and a small screen. Sign in as C and check the Accounts empty state.
4. Have the authorized backend funding owner post additional synthetic funding while A has the old amount on screen. Compare the new exact amount to the posted projection. Refresh detail, then refresh Accounts and verify Home and Accounts reflect the new amount. Confirm list refresh restarts pagination and the detail refresh targets the selected account.
5. While a screen has data, turn off device connectivity and refresh. Verify offline feedback, hidden old amount, and recovery via **Try again** after reconnect. Exercise loading and service-unavailable feedback through an approved QA network condition. Expire or revoke the synthetic session, then verify account data is hidden when recovery fails and the app offers sign-in or session retry. Switch to B with a read in flight and check that A’s data and detail selection cannot reappear.

## Evidence

Record PASS, FAIL, or BLOCKED per case with platform, OS, build and commit, backend revision, contract SHA, and sanitized evidence. Keep credentials, full identifiers, and raw payloads out of reports and screenshots.
