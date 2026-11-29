import type { TransferReceipt, TransferRequest, TransferResponse } from '../src/api/transfer-response';
import { createTransferAttempt } from '../src/transfers/attempt';
import { createTransferStore } from '../src/transfers/store';

const { createHash } = jest.requireActual('node:crypto');
const actor = 'issuer/customer-a/mobile/api';
const key = 'd'.repeat(64);
const request: TransferRequest = {
  sourceAccountId: '00000000-0000-4000-8000-00000000000a',
  recipientReference: ' Cafe\u0301 🪙\n ',
  currency: 'PHP',
  amountMinor: '9223372036854775807',
};
const receipt: TransferReceipt = {
  ...request, transferId: '00000000-0000-4000-8000-000000000001',
  postedAt: '2026-11-18T02:30:00Z', status: 'POSTED',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { resolve, promise };
}

function setup() {
  const values = new Map<string, string>();
  const secure = {
    read: jest.fn(async (slot: string) => values.get(slot) ?? null),
    write: jest.fn(async (slot: string, value: string) => { values.set(slot, value); }),
    remove: jest.fn(async (slot: string) => { values.delete(slot); }),
  };
  const vault = () => createTransferStore(secure, async value => createHash('sha256').update(value).digest('hex'));
  const post = jest.fn<Promise<TransferResponse>, [TransferRequest, string]>(async () => ({ kind: 'posted', receipt }));
  const getReceipt = jest.fn<Promise<TransferReceipt>, [string]>(async () => receipt);
  const posted = jest.fn();
  const randomKey = jest.fn(async () => key);
  const create = (binding = actor, postsEnabled = true) => {
    const scope = new AbortController();
    const attempt = createTransferAttempt({
      store: vault()(binding), signal: scope.signal, postsEnabled, readsEnabled: true, post, getReceipt, posted, randomKey,
    });
    return { attempt, scope };
  };
  return { create, getReceipt, post, posted, randomKey, values, secure };
}

it('persists before dispatch, locks duplicate and stale confirms, and replays a dropped committed response only on demand', async () => {
  const { create, post, posted, values, randomKey } = setup();
  const a = create();
  const entered = deferred<void>();
  const drop = deferred<void>();
  let ledgerPosts = 0;
  post.mockImplementationOnce(async (sent, originalKey) => {
    expect([...values.values()]).toContain(createHash('sha256').update(originalKey).digest('hex'));
    expect([...values.values()].map(value => value.startsWith('{') ? JSON.parse(value).record.request : null))
      .toContainEqual(sent);
    ledgerPosts++;
    entered.resolve();
    await drop.promise;
    throw new Error('Connection dropped after test ledger commit');
  });
  await a.attempt.restore();
  const mutable = { ...request, sourceAccountId: request.sourceAccountId.toUpperCase() };
  const review = a.attempt.review(mutable)!;
  mutable.recipientReference = 'different';
  const submitting = review.confirm();
  await entered.promise;
  await review.confirm();
  expect(post).toHaveBeenCalledTimes(1);
  a.scope.abort();
  drop.resolve();
  await submitting;
  expect(posted).not.toHaveBeenCalled();

  const restarted = create().attempt;
  await restarted.restore();
  const unresolved = restarted.snapshot();
  expect(unresolved).toMatchObject({ kind: 'unresolved', status: 'pending', request });
  expect(restarted.review({ ...request, amountMinor: '500' })).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(1);
  await Promise.all([restarted.replay(unresolved), restarted.replay(unresolved)]);
  await restarted.replay(unresolved);
  expect(post.mock.calls).toEqual([[request, key], [request, key]]);
  expect(randomKey).toHaveBeenCalledTimes(1);
  expect(ledgerPosts).toBe(1);
  expect(posted).toHaveBeenCalledTimes(1);
  expect(restarted.snapshot()).toEqual({ kind: 'settled', result: { state: 'posted', receiptId: receipt.transferId } });
  expect([...values.values()].join('')).not.toContain(key);
  expect([...values.values()].join('')).not.toContain(request.amountMinor);
});

it('keeps the armed transfer inaccessible to another actor or environment and disregards a late response', async () => {
  const { create, post, posted } = setup();
  const a = create();
  const reply = deferred<TransferResponse>();
  const entered = deferred<void>();
  post.mockImplementationOnce(() => { entered.resolve(); return reply.promise; });
  await a.attempt.restore();
  const beforeSwitch = a.attempt.review(request)!.confirm();
  await entered.promise;
  a.scope.abort();
  for (const binding of ['issuer/customer-b/mobile/api', 'issuer/customer-a/mobile/other-api']) {
    const other = create(binding).attempt;
    await other.restore();
    expect(other.snapshot()).toEqual({ kind: 'idle' });
    expect(other.selectReceipt()).toBe(false);
    await other.replay(other.snapshot());
  }
  reply.resolve({ kind: 'posted', receipt });
  await beforeSwitch;
  expect(posted).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledTimes(1);
  const sameActor = create().attempt;
  await sameActor.restore();
  expect(sameActor.snapshot()).toMatchObject({ kind: 'unresolved', request });
  expect(sameActor.selectedReceipt()).toBeUndefined();
});

it('fails closed when the guard survives a missing payload and repairs a failed write without submitting', async () => {
  const { create, post, secure, values } = setup();
  const a = create().attempt;
  await a.restore();
  secure.write.mockRejectedValueOnce(new Error('Disk write failed'));
  await a.review(request)!.confirm();
  expect(a.snapshot()).toMatchObject({ kind: 'unresolved', storageIssue: true });
  expect(post).not.toHaveBeenCalled();
  await a.retryStorage();
  expect(a.snapshot()).toMatchObject({ kind: 'unresolved', request });
  expect(post).not.toHaveBeenCalled();
  const payloadSlot = [...values.keys()].find(slot => !slot.includes('.guard.'))!;
  values.delete(payloadSlot);
  const restarted = create().attempt;
  await restarted.restore();
  expect(restarted.snapshot()).toEqual({ kind: 'storage' });
  expect(restarted.review(request)).toBeUndefined();
  await restarted.replay(restarted.snapshot());
  expect(post).not.toHaveBeenCalled();
});

it('restores a crash between saving the payload and arming the guard without auto-dispatch', async () => {
  const { create, post, secure } = setup();
  const a = create().attempt;
  await a.restore();
  secure.write.mockImplementationOnce(async (slot, value) => {
    await secure.write(slot, value);
    secure.write.mockRejectedValueOnce(new Error('Guard write failed'));
  });
  await a.review(request)!.confirm();
  expect(post).not.toHaveBeenCalled();
  const restarted = create().attempt;
  await restarted.restore();
  expect(restarted.snapshot()).toMatchObject({ kind: 'unresolved', request });
  expect(post).not.toHaveBeenCalled();
  await restarted.replay(restarted.snapshot());
  expect(post).toHaveBeenCalledWith(request, key);
});

it('shows contention separately and closes a replayed decline, preserving it on storage failure', async () => {
  const { create, post, posted, secure, randomKey } = setup();
  post.mockResolvedValueOnce({ kind: 'busy' })
    .mockImplementationOnce(async () => {
      secure.write.mockRejectedValueOnce(new Error('Finalization failed'));
      return { kind: 'declined', code: 'INSUFFICIENT_FUNDS' };
    });
  const { attempt } = create();
  await attempt.restore();
  await attempt.review(request)!.confirm();
  expect(attempt.snapshot()).toMatchObject({ kind: 'unresolved', status: 'busy' });
  await attempt.replay(attempt.snapshot());
  expect(attempt.snapshot()).toMatchObject({ kind: 'settled', result: { state: 'declined', code: 'INSUFFICIENT_FUNDS' }, storageIssue: true });
  expect(attempt.review(request)).toBeUndefined();
  await attempt.replay(attempt.snapshot());
  await attempt.retryStorage();
  expect(post.mock.calls).toEqual([[request, key], [request, key]]);
  expect(posted).not.toHaveBeenCalled();
  const restarted = create().attempt;
  await restarted.restore();
  expect(restarted.snapshot()).toEqual({ kind: 'settled', result: { state: 'declined', code: 'INSUFFICIENT_FUNDS' } });
  randomKey.mockResolvedValueOnce('e'.repeat(64));
  await restarted.review({ ...request, amountMinor: '73' })!.confirm();
  expect(post.mock.calls[2]).toEqual([{ ...request, amountMinor: '73' }, 'e'.repeat(64)]);
});

it('keeps conflicts armed through restart and offers no replay or replacement', async () => {
  const { create, post, getReceipt } = setup();
  post.mockResolvedValueOnce({ kind: 'conflict' });
  const initial = create().attempt;
  await initial.restore();
  await initial.review(request)!.confirm();
  const attempt = create().attempt;
  await attempt.restore();
  expect(attempt.snapshot()).toMatchObject({ kind: 'unresolved', status: 'conflict' });
  await attempt.replay(attempt.snapshot());
  await attempt.lookUp(attempt.snapshot());
  expect(attempt.review(request)).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(1);
  expect(getReceipt).not.toHaveBeenCalled();
});

it('keeps a newer guard armed if the recovered terminal record belongs to an earlier key', async () => {
  const { create, post, values, randomKey } = setup();
  const initial = create().attempt;
  await initial.restore();
  await initial.review(request)!.confirm();
  const slot = [...values.keys()][0];
  const previous = values.get(slot)!;
  randomKey.mockResolvedValueOnce('c'.repeat(64));
  post.mockResolvedValueOnce({ kind: 'unknown' });
  await initial.review({ ...request, amountMinor: '20' })!.confirm();
  values.set(slot, previous);

  const restarted = create().attempt;
  await restarted.restore();
  expect(restarted.snapshot()).toEqual({ kind: 'storage' });
  expect(restarted.review(request)).toBeUndefined();
  expect([...values.keys()].some(key => key.includes('.guard.'))).toBe(true);
  expect(post).toHaveBeenCalledTimes(2);
});

it('uses an authorized known receipt lookup and matches all the original fields before settling', async () => {
  const { create, post, getReceipt, posted } = setup();
  post.mockResolvedValueOnce({ kind: 'unknown', receiptId: receipt.transferId });
  getReceipt.mockResolvedValueOnce({ ...receipt, amountMinor: '9' });
  const a = create().attempt;
  await a.restore();
  await a.review(request)!.confirm();
  const paused = create(actor, false).attempt;
  await paused.restore();
  await paused.replay(paused.snapshot());
  await paused.lookUp(paused.snapshot());
  expect(paused.snapshot()).toMatchObject({ kind: 'unresolved', lookupFailed: true });
  expect(posted).not.toHaveBeenCalled();
  await paused.lookUp(paused.snapshot());
  expect(post).toHaveBeenCalledTimes(1);
  expect(getReceipt.mock.calls).toEqual([[receipt.transferId], [receipt.transferId]]);
  expect(paused.selectReceipt()).toBe(true);
  expect(paused.selectedReceipt()).toBe(receipt.transferId);
});

it('does not resolve an earlier unknown outcome with a later request or access rejection', async () => {
  const { create, post } = setup();
  post.mockResolvedValueOnce({ kind: 'unknown' }).mockResolvedValueOnce({ kind: 'invalid' })
    .mockResolvedValueOnce({ kind: 'unauthenticated' });
  const attempt = create().attempt;
  await attempt.restore();
  await attempt.review(request)!.confirm();
  await attempt.replay(attempt.snapshot());
  expect(attempt.snapshot()).toMatchObject({ kind: 'unresolved', request });
  await attempt.replay(attempt.snapshot());
  expect(attempt.snapshot()).toMatchObject({ kind: 'unresolved', access: 'unauthenticated' });
  await attempt.replay(attempt.snapshot());
  expect(post).toHaveBeenCalledTimes(3);
});
