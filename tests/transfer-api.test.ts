import { createBankingApi, type TransferPost } from '../src/api/banking-api';
import type { TransferRequest } from '../src/api/transfer-response';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const baseUrl = 'https://api.example/api/v1';
const accessToken = 'test-token';
const key = 'abcdef_123';
const transferId = '00000000-0000-4000-8000-000000000002';
const request: TransferRequest = {
  sourceAccountId: '00000000-0000-4000-8000-000000000001',
  recipientReference: ' rcp_É\u0301🎉\n ',
  amountMinor: '9007199254740993',
  currency: 'PHP',
};
const receipt = { ...request, transferId, postedAt: '2026-11-18T02:30:00Z', status: 'POSTED' };

function response(status: number, contentType: string, body: unknown, location?: string) {
  const headers = new Headers({ 'Content-Type': contentType });
  if (location !== undefined) headers.set('Location', location);
  return { status, headers, text: async () => JSON.stringify(body) };
}

function setup() {
  const post = jest.fn<ReturnType<TransferPost>, Parameters<TransferPost>>();
  return { post, api: createBankingApi({ baseUrl, postTransfer: post }) };
}

it.each(['9007199254740993', '9223372036854775807'])('preserves %s and the opaque reference through exact 201 replay', async amountMinor => {
  const { post, api } = setup();
  const payload = { ...request, amountMinor };
  const posted = { ...receipt, amountMinor };
  post.mockResolvedValue(response(201, 'application/json; charset=utf-8', posted, `/api/v1/transfers/${transferId}`));
  await expect(api.createInternalTransfer(payload, key, { accessToken })).resolves.toEqual({ kind: 'posted', receipt: posted });
  await expect(api.createInternalTransfer(payload, key, { accessToken })).resolves.toEqual({ kind: 'posted', receipt: posted });
  expect(post.mock.calls.map(([url, token, sentKey, body]) => [url, token, sentKey, body]))
    .toEqual(Array(2).fill([`${baseUrl}/transfers`, accessToken, key, JSON.stringify(payload)]));
});

it.each([
  [422, 'INSUFFICIENT_FUNDS', { kind: 'declined', code: 'INSUFFICIENT_FUNDS' }],
  [422, 'TRANSFER_LIMIT_EXCEEDED', { kind: 'declined', code: 'TRANSFER_LIMIT_EXCEEDED' }],
  [422, 'SAME_ACCOUNT', { kind: 'declined', code: 'SAME_ACCOUNT' }],
  [422, 'ACCOUNT_UNAVAILABLE', { kind: 'declined', code: 'ACCOUNT_UNAVAILABLE' }],
  [409, 'IDEMPOTENCY_CONFLICT', { kind: 'conflict' }],
  [503, 'TRANSFER_BUSY', { kind: 'busy' }],
  [400, 'INVALID_REQUEST', { kind: 'invalid' }],
  [401, 'UNAUTHORIZED', { kind: 'unauthenticated' }],
  [403, 'FORBIDDEN', { kind: 'forbidden' }],
  [404, 'NOT_FOUND', { kind: 'not-found' }],
  [422, 'TRANSFER_BUSY', { kind: 'unknown' }],
  [500, 'INTERNAL_ERROR', { kind: 'unknown' }],
])('classifies HTTP %s %s through the pinned problem codes', async (status, code, expected) => {
  const { post, api } = setup();
  post.mockResolvedValue(response(status, 'application/problem+json', {
    status, code, type: 'urn:tiwalo:problem:test', title: 'Untrusted text',
  }));
  await expect(api.createInternalTransfer(request, key, { accessToken })).resolves.toEqual(expected);
  expect(post).toHaveBeenCalledTimes(1);
});

it('preserves only a validated receipt candidate when Location is absent', async () => {
  const { post, api } = setup();
  post.mockResolvedValueOnce(response(201, 'application/json', receipt))
    .mockResolvedValueOnce(response(201, 'application/json', receipt, '/api/v1/transfers/00000000-0000-4000-8000-000000000007'))
    .mockResolvedValueOnce(response(201, 'application/json', { ...receipt, amountMinor: '1' }, `/api/v1/transfers/${transferId}`))
    .mockResolvedValueOnce(response(201, 'text/plain', receipt, `/api/v1/transfers/${transferId}`));
  await expect(api.createInternalTransfer(request, key, { accessToken })).resolves.toEqual({ kind: 'unknown', receiptId: transferId });
  for (let index = 0; index < 3; index++) {
    await expect(api.createInternalTransfer(request, key, { accessToken })).resolves.toEqual({ kind: 'unknown' });
  }
});

it('rejects out-of-range, numeric and noncanonical centavos and invalid keys before POST', async () => {
  const { post, api } = setup();
  for (const amountMinor of ['9223372036854775808', '0', '01', 9007199254740992]) {
    const payload = { ...request, amountMinor } as TransferRequest;
    await expect(api.createInternalTransfer(payload, key, { accessToken })).rejects.toMatchObject({ kind: 'invalid-request' });
  }
  await expect(api.createInternalTransfer(request, '', { accessToken })).rejects.toMatchObject({ kind: 'invalid-request' });
  expect(post).not.toHaveBeenCalled();
});

it('does not send after pre-abort or retry a network error', async () => {
  const { post, api } = setup();
  const controller = new AbortController();
  controller.abort();
  await expect(api.createInternalTransfer(request, key, { accessToken, signal: controller.signal }))
    .rejects.toMatchObject({ kind: 'canceled' });
  expect(post).not.toHaveBeenCalled();
  post.mockRejectedValueOnce(new Error('unavailable'));
  await expect(api.createInternalTransfer(request, key, { accessToken })).rejects.toMatchObject({ kind: 'network' });
  expect(post).toHaveBeenCalledTimes(1);
});
