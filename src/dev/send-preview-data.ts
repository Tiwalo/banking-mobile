import type { components } from '@/api/generated/banking';
import { isProblem, isTransferReceipt } from '@/api/generated/validate.cjs';
import { declineMessages, isDeclineCode, matchesTransfer } from '@/api/transfer-response';

export { emptyDraft, reviewDraft, type DraftErrors, type TransferDraft } from '@/transfers/draft';

type Account = components['schemas']['Account'];
type Problem = components['schemas']['Problem'];
export type TransferRequest = components['schemas']['TransferRequest'];
export type TransferReceipt = components['schemas']['TransferReceipt'];

export const previewAccounts: readonly Account[] = [
  { accountId: '00000000-0000-4000-8000-000000000101', recipientReference: 'rcp_demo_alder', status: 'ACTIVE', currency: 'PHP', availableBalanceMinor: '500000' },
  { accountId: '00000000-0000-4000-8000-000000000202', recipientReference: 'rcp_demo_birch', status: 'ACTIVE', currency: 'PHP', availableBalanceMinor: '100000' },
  { accountId: '00000000-0000-4000-8000-000000000303', recipientReference: 'rcp_demo_cedar', status: 'FROZEN', currency: 'PHP', availableBalanceMinor: '120050' },
  { accountId: '00000000-0000-4000-8000-000000000404', recipientReference: 'rcp_demo_dale', status: 'CLOSED', currency: 'PHP', availableBalanceMinor: '0' },
];

export type PreviewOutcome =
  | { kind: 'posted'; receipt: TransferReceipt }
  | { kind: 'declined' | 'blocked'; message: string }
  | { kind: 'unknown' | 'conflict' };

type FixtureResponse = { status: number; body: unknown; location?: string };

export function interpretFixtureResponse(request: TransferRequest, response?: FixtureResponse): PreviewOutcome {
  if (!response) return { kind: 'unknown' };
  const { status, body, location } = response;
  if (status === 201 && isTransferReceipt(body) && location === `/api/v1/transfers/${body.transferId}` &&
    matchesTransfer(body, request)) {
    return { kind: 'posted', receipt: body };
  }

  if (isProblem(body) && body.status === status) {
    if (status === 422 && isDeclineCode(body.code)) {
      return { kind: 'declined', message: declineMessages[body.code] };
    }
    if (status === 409 && body.code === 'IDEMPOTENCY_CONFLICT') return { kind: 'conflict' };
    if (status === 401 && body.code === 'UNAUTHORIZED') {
      return { kind: 'blocked', message: 'Sign in again before continuing with this transfer.' };
    }
    if (status === 403 && body.code === 'FORBIDDEN') {
      return { kind: 'blocked', message: 'This session does not have permission to send money.' };
    }
    if (status === 404 && body.code === 'NOT_FOUND') {
      return { kind: 'blocked', message: 'The source account is unavailable.' };
    }
    if (status === 400 && body.code === 'INVALID_REQUEST') {
      return { kind: 'blocked', message: 'The service could not accept the transfer details.' };
    }
  }

  return { kind: 'unknown' };
}

const fixtureProblems = {
  insufficientFunds: [422, 'INSUFFICIENT_FUNDS'],
  limitExceeded: [422, 'TRANSFER_LIMIT_EXCEEDED'],
  sameAccount: [422, 'SAME_ACCOUNT'],
  accountUnavailable: [422, 'ACCOUNT_UNAVAILABLE'],
  busy: [503, 'TRANSFER_BUSY'],
  conflict: [409, 'IDEMPOTENCY_CONFLICT'],
  unauthorized: [401, 'UNAUTHORIZED'],
  forbidden: [403, 'FORBIDDEN'],
  missingSource: [404, 'NOT_FOUND'],
} as const satisfies Record<string, readonly [number, Problem['code']]>;

type TransferScenario = 'posted' | 'timeout' | 'interrupted' | 'unverifiable' | keyof typeof fixtureProblems;
type AccountScenario = 'loading' | 'readFailure' | 'empty' | 'ineligible';
export type PreviewScenario = TransferScenario | AccountScenario;

export const previewScenarios: Record<PreviewScenario, string> = {
  posted: 'Posted transfer',
  insufficientFunds: 'Decline · Insufficient funds',
  limitExceeded: 'Decline · Transfer limit',
  sameAccount: 'Decline · Same account',
  accountUnavailable: 'Decline · Account unavailable',
  timeout: 'Unknown · Timeout',
  interrupted: 'Unknown · Interrupted submission',
  busy: 'Unknown · Service busy',
  unverifiable: 'Unknown · Unverifiable response',
  conflict: 'Conflict',
  unauthorized: 'Access · Sign-in required',
  forbidden: 'Access · Permission denied',
  missingSource: 'Access · Source unavailable',
  loading: 'Accounts · Loading',
  readFailure: 'Accounts · Read failure',
  empty: 'Accounts · None',
  ineligible: 'Accounts · No active accounts',
};

export function accountsForScenario(scenario: PreviewScenario): readonly Account[] {
  if (scenario === 'ineligible') return previewAccounts.filter(account => account.status !== 'ACTIVE');
  if (scenario === 'loading' || scenario === 'readFailure' || scenario === 'empty') return [];
  return previewAccounts;
}

export const sendReceiptHandle = 'demo-send-receipt';

export function runTransferFixture(scenario: PreviewScenario, request: TransferRequest): PreviewOutcome {
  if (Object.hasOwn(fixtureProblems, scenario)) {
    const [status, code] = fixtureProblems[scenario as keyof typeof fixtureProblems];
    const body = { status, code, title: 'Synthetic problem', type: 'urn:tiwalo:problem:preview' } satisfies Problem;
    return interpretFixtureResponse(request, { status, body });
  }

  if (scenario === 'posted' || scenario === 'unverifiable') {
    const receipt: TransferReceipt = {
      ...request,
      transferId: '00000000-0000-4000-8000-000000000002',
      status: 'POSTED',
      postedAt: '2026-11-18T02:30:00Z',
    };
    return interpretFixtureResponse(request, {
      status: 201,
      body: receipt,
      location: scenario === 'posted' ? `/api/v1/transfers/${receipt.transferId}` : undefined,
    });
  }

  return interpretFixtureResponse(request);
}
