import { isAccount } from '../src/api/generated/validate.cjs';
import {
  accountsForScenario, interpretFixtureResponse, previewAccounts, reviewDraft, runTransferFixture,
  type TransferRequest,
} from '../src/dev/send-preview-data';

const draft = { sourceAccountId: previewAccounts[0].accountId, recipientReference: ' rcp_MixedÉ ', amount: '92233720368547758,07' };
const request: TransferRequest = {
  sourceAccountId: draft.sourceAccountId,
  recipientReference: draft.recipientReference,
  currency: 'PHP',
  amountMinor: '9223372036854775807',
};

it('validates the synthetic accounts and keeps centavos and the opaque recipient exact', () => {
  expect(previewAccounts.every(isAccount)).toBe(true);
  expect(reviewDraft(draft, previewAccounts)).toEqual({ request });
  const reference = '🟣'.repeat(128);
  expect(reviewDraft({ ...draft, recipientReference: reference }, previewAccounts))
    .toEqual({ request: { ...request, recipientReference: reference } });
});

it.each(['', '-1', '0', '0.00', '1,234', '1.002', '1e2', '92233720368547758.08'])('rejects amount %j', amount => {
  expect(reviewDraft({ ...draft, amount }, previewAccounts)).toHaveProperty('errors.amount');
});

it.each(['', '🟣'.repeat(129), '\uD800', previewAccounts[0].recipientReference])('rejects recipient %j', recipientReference => {
  expect(reviewDraft({ ...draft, recipientReference }, previewAccounts)).toHaveProperty('errors.recipientReference');
});

it('rejects missing, frozen, closed, and no longer owned sources', () => {
  for (const sourceAccountId of ['', previewAccounts[2].accountId, previewAccounts[3].accountId]) {
    expect(reviewDraft({ ...draft, sourceAccountId }, previewAccounts)).toHaveProperty('errors.sourceAccountId');
  }
  expect(reviewDraft(draft, accountsForScenario('empty'))).toHaveProperty('errors.sourceAccountId');
});

it.each([
  ['insufficientFunds', 'declined'], ['limitExceeded', 'declined'], ['sameAccount', 'declined'],
  ['accountUnavailable', 'declined'], ['timeout', 'unknown'], ['interrupted', 'unknown'],
  ['busy', 'unknown'], ['unverifiable', 'unknown'], ['conflict', 'conflict'],
  ['unauthorized', 'blocked'], ['forbidden', 'blocked'], ['missingSource', 'blocked'],
] as const)('classifies %s as %s', (scenario, kind) => {
  expect(runTransferFixture(scenario, request).kind).toBe(kind);
});

it('only accepts a matching posted receipt and its contracted Location', () => {
  const posted = runTransferFixture('posted', request);
  expect(posted).toMatchObject({ kind: 'posted', receipt: { ...request, status: 'POSTED' } });
  if (posted.kind !== 'posted') throw new Error('Expected the posted fixture');

  const { receipt } = posted;
  const location = `/api/v1/transfers/${receipt.transferId}`;
  expect(interpretFixtureResponse(request, { status: 201, body: receipt, location })).toEqual(posted);
  for (const body of [
    { ...receipt, amountMinor: '1' },
    { ...receipt, recipientReference: receipt.recipientReference.toLowerCase() },
    { ...receipt, sourceAccountId: previewAccounts[1].accountId },
    { ...receipt, postedAt: 'tomorrow' },
    { ...receipt, status: 'PENDING' },
  ]) {
    expect(interpretFixtureResponse(request, { status: 201, body, location })).toEqual({ kind: 'unknown' });
  }
});

it('uses local guidance only for contracted problem status and code pairs', () => {
  const body = { type: 'urn:tiwalo:problem:preview', title: 'Opaque backend title', status: 422, code: 'INSUFFICIENT_FUNDS', detail: 'Private account details' };
  expect(interpretFixtureResponse(request, { status: 422, body })).toEqual({
    kind: 'declined', message: 'The source account had insufficient funds for this transfer.',
  });
  expect(interpretFixtureResponse(request, { status: 503, body })).toEqual({ kind: 'unknown' });
  expect(interpretFixtureResponse(request, { status: 422, body: { ...body, code: 'FUTURE_DECLINE' } })).toEqual({ kind: 'unknown' });
});
