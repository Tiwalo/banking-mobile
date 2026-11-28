# Backend MVP alignment — planning baseline, not runtime contract
Source: previously supplied banking-core-api MVP plan (Pasted text(4).txt); actual branches and API availability must be checked by Codex. No implementation status asserted here.

| Backend milestone | Mobile dependency |
| --- | --- |
| B0 chore/backend-verification | M0 reproducible environment; independent scaffold work possible |
| B1 feat/api-v1-contract | M1 OpenAPI 3.1 `api/openapi/banking-v1.yaml`, `/api/v1`, immutable artifact pin; mark runtime availability separately |
| B2 feat/identity-and-accounts | M2 verified issuer/subject actor mapping, owner-scoped accounts, separate operator roles, opaque recipient references |
| B3 feat/ledger-posting | M3 real funded balances from balanced sealed ledger postings; no holds in planned MVP |
| B4 feat/atomic-internal-transfers | M4 synchronous atomic posting, owner-scoped receipt lookup, actor-scoped idempotency, stored definite declines, rollback releases claim, same key replay |
| B5 feat/reconciliation-investigation | Web operator-only read findings; cross-repo release evidence, no mobile ops |

Backend owns ledger, limits, ownership, statuses and financial data. PHP centavos stored as checked long/BIGINT, decimal strings on wire. B1 plans 201 and replay, 409 conflicting key, 422 definite business decline, retryable 503, RFC 9457; actual schema/semantics must be verified. Technical/network ambiguity stays unresolved until documented lookup or same-key replay; original definite decline replays even after funding. No assumptions about arbitrary transfer status lookup or receipt ID discovery after response loss; use documented same-key replay if lookup is unavailable. Do not invent a customer history feed, recipient name lookup/validation, filters, profile fields, account status enum, or ledger data. Record gaps with owner, required contract change, affected feature and safe interim state. No other repository edits without approval.

## M2-02 contract gaps

- **Display name** · Identity and banking API owners need to approve a customer display-name field and its source. Home uses a generic welcome.
- **Profile** · Banking API owner needs to publish the permitted read-only customer fields and authorization rules. Profile provides session controls.
- **Recent transactions and Activity** · Banking API owner needs to publish an owner-scoped history query with ordering, pagination, and transaction display fields. Home omits recent rows and Activity explains the unavailability. Receipt lookup remains available only by a known transfer ID and cannot enumerate activity.

## M3-02 customer transaction activity

**Owner** `banking-core-api`. The mobile pin at `fc06aebdc53ae2e4a28e54aaeb875294e317e8c1` has no customer history, account-scoped activity, history filters, or general transaction details. Account paging lists deposit accounts. Receipt lookup resolves a known posted transfer for the initiating source owner.

To enable activity, publish an immutable OpenAPI revision and verify a synthetic deployment with owner-scoped history and account scoping, stable row identity and server ordering, bounded pagination, and authorized display fields for incoming and outgoing entries and their statuses. Publish the supported filters and detail access rules before mobile exposes those controls.

The Activity tab and successfully loaded owned-account details explain that transaction history is unavailable. Home retains its existing availability message. These surfaces issue no history or receipt requests for activity.
