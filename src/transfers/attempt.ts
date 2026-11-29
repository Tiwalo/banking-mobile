import { matchesTransfer, type TransferReceipt, type TransferRequest, type TransferResponse } from '@/api/transfer-response';
import { isIdempotencyKey, isTransferRequest } from '@/api/generated/validate.cjs';

import { isPendingTransfer, type PendingTransfer, type SettledTransfer, type TransferStore } from './store';

type RecoveryIssue = 'unauthenticated' | 'forbidden' | 'not-found';
export type TransferView =
  | { kind: 'loading' | 'idle' | 'storage' }
  | { kind: 'processing'; request: TransferRequest }
  | { kind: 'unresolved'; status: PendingTransfer['state']; request: TransferRequest; canLookUp: boolean;
      access?: RecoveryIssue; storageIssue?: true; lookupFailed?: true }
  | { kind: 'settled'; result: SettledTransfer; storageIssue?: true };

type Dependencies = {
  store: TransferStore;
  signal: AbortSignal;
  postsEnabled: boolean;
  readsEnabled: boolean;
  randomKey(): Promise<string>;
  post(request: TransferRequest, key: string): Promise<TransferResponse>;
  getReceipt(id: string): Promise<TransferReceipt>;
  posted(): void;
};

export type ReviewedTransfer = { request: TransferRequest; confirm(): Promise<void>; discard(): void };
let nextTransferScope = 0;

export function createTransferAttempt(deps: Dependencies) {
  let view: TransferView = { kind: 'loading' };
  let pending: PendingTransfer | undefined;
  let selected: string | undefined;
  let currentReview: ReviewedTransfer | undefined;
  let repair: (() => Promise<void>) | undefined;
  let locked = false;
  const listeners = new Set<() => void>();

  function publish(next: TransferView) {
    if (deps.signal.aborted) return;
    view = next;
    listeners.forEach(listener => listener());
  }

  deps.signal.addEventListener('abort', () => {
    pending = undefined;
    selected = undefined;
    currentReview = undefined;
    repair = undefined;
    view = { kind: 'loading' };
    listeners.forEach(listener => listener());
    listeners.clear();
  }, { once: true });

  async function run(work: () => Promise<void>) {
    if (locked || deps.signal.aborted) return;
    locked = true;
    try {
      await work();
    } finally {
      locked = false;
    }
  }

  function unresolved(attempt: PendingTransfer, access?: RecoveryIssue, storageIssue?: true, lookupFailed?: true) {
    publish({ kind: 'unresolved', status: attempt.state, request: attempt.request,
      canLookUp: !!attempt.receiptId && deps.readsEnabled, access, storageIssue, lookupFailed });
  }

  async function restore() {
    try {
      const record = await deps.store.load();
      if (deps.signal.aborted) return;
      if (!record) publish({ kind: 'idle' });
      else if (isPendingTransfer(record)) {
        pending = record;
        unresolved(record);
      } else publish({ kind: 'settled', result: record });
    } catch {
      publish({ kind: 'storage' });
    }
  }

  async function savePending(attempt: PendingTransfer, access?: RecoveryIssue, showUnresolved = true) {
    if (deps.signal.aborted) return false;
    pending = attempt;
    try {
      await deps.store.arm(attempt);
      if (deps.signal.aborted) return false;
      repair = undefined;
      if (showUnresolved) unresolved(attempt, access);
      return true;
    } catch {
      if (deps.signal.aborted) return false;
      repair = async () => { await savePending(attempt, access); };
      unresolved(attempt, access, true);
      return false;
    }
  }

  async function saveResult(attempt: PendingTransfer, result: SettledTransfer) {
    if (deps.signal.aborted) return;
    try {
      await deps.store.settle(attempt.key, result);
      if (deps.signal.aborted) return;
      pending = undefined;
      repair = undefined;
      publish({ kind: 'settled', result });
    } catch {
      if (deps.signal.aborted) return;
      repair = () => saveResult(attempt, result);
      publish({ kind: 'settled', result, storageIssue: true });
    }
  }

  async function confirmed(attempt: PendingTransfer, receipt: TransferReceipt) {
    if (deps.signal.aborted) return;
    deps.posted();
    await saveResult(attempt, { state: 'posted', receiptId: receipt.transferId });
  }

  async function dispatch(attempt: PendingTransfer, first: boolean) {
    if (deps.signal.aborted) return;
    publish({ kind: 'processing', request: attempt.request });
    let response: TransferResponse;
    try {
      response = await deps.post(attempt.request, attempt.key);
    } catch {
      response = { kind: 'unknown' };
    }
    if (deps.signal.aborted) return;
    switch (response.kind) {
      case 'posted':
        await confirmed(attempt, response.receipt);
        break;
      case 'declined':
        await saveResult(attempt, { state: 'declined', code: response.code });
        break;
      case 'invalid':
        if (first) await saveResult(attempt, { state: 'rejected' });
        else await savePending(attempt);
        break;
      case 'conflict':
      case 'busy':
        await savePending({ ...attempt, state: response.kind });
        break;
      case 'unknown':
        await savePending({ ...attempt, state: 'pending', receiptId: response.receiptId ?? attempt.receiptId });
        break;
      default:
        unresolved(attempt, response.kind);
    }
  }

  return {
    scopeId: ++nextTransferScope,
    postsEnabled: deps.postsEnabled,
    readsEnabled: deps.readsEnabled,
    snapshot: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    restore: () => run(restore),
    review(request: TransferRequest): ReviewedTransfer | undefined {
      if (deps.signal.aborted || !deps.postsEnabled || (view.kind !== 'idle' && (view.kind !== 'settled' || view.storageIssue)) ||
        !isTransferRequest(request) || /[\uD800-\uDFFF]/u.test(request.recipientReference)) return;
      const canonical = Object.freeze({
        sourceAccountId: request.sourceAccountId.toLowerCase(),
        recipientReference: request.recipientReference,
        currency: request.currency,
        amountMinor: request.amountMinor,
      });
      const startedIn = view;
      const review: ReviewedTransfer = {
        request: canonical,
        discard() { if (currentReview === review) currentReview = undefined; },
        confirm: () => run(async () => {
          if (currentReview !== review || startedIn !== view) return;
          currentReview = undefined;
          selected = undefined;
          publish({ kind: 'processing', request: canonical });
          let key: string;
          try {
            key = await deps.randomKey();
            if (!isIdempotencyKey(key)) throw new Error('Invalid generated transfer key');
          } catch {
            publish({ kind: 'storage' });
            return;
          }
          const attempt: PendingTransfer = { state: 'pending', key, request: canonical };
          if (await savePending(attempt, undefined, false)) await dispatch(attempt, true);
        }),
      };
      currentReview = review;
      return review;
    },
    replay(expected: TransferView) {
      return run(async () => {
        if (view !== expected || !deps.postsEnabled || view.kind !== 'unresolved' || view.storageIssue || view.access ||
          !pending || pending.state === 'conflict' || (pending.receiptId && !view.lookupFailed)) return;
        const attempt = pending;
        publish({ kind: 'processing', request: attempt.request });
        if (await savePending(attempt, undefined, false)) await dispatch(attempt, false);
      });
    },
    lookUp(expected: TransferView) {
      return run(async () => {
        if (view !== expected || !deps.readsEnabled || view.kind !== 'unresolved' || view.storageIssue || !pending?.receiptId ||
          pending.state === 'conflict') return;
        const attempt = pending;
        const id = pending.receiptId;
        publish({ kind: 'processing', request: attempt.request });
        let receipt: TransferReceipt;
        try {
          receipt = await deps.getReceipt(id);
        } catch {
          unresolved(attempt, undefined, undefined, true);
          return;
        }
        if (receipt.transferId.toLowerCase() === id.toLowerCase() && matchesTransfer(receipt, attempt.request)) {
          await confirmed(attempt, receipt);
        } else unresolved(attempt, undefined, undefined, true);
      });
    },
    retryStorage: () => run(async () => {
      if (repair) await repair();
      else if (view.kind === 'storage') await restore();
    }),
    selectReceipt() {
      if (deps.signal.aborted || !deps.readsEnabled || view.kind !== 'settled' || view.result.state !== 'posted') return false;
      selected = view.result.receiptId;
      return true;
    },
    selectedReceipt: () => selected,
  };
}

export type TransferAttempt = ReturnType<typeof createTransferAttempt>;
