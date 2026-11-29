import type { components, operations } from './generated/banking';
import { isProblem, isTransferReceipt } from './generated/validate.cjs';

type Create = operations['createInternalTransfer'];
export type TransferRequest = Create['requestBody']['content']['application/json'];
export type TransferReceipt = components['schemas']['TransferReceipt'];
export type DeclineCode = Create['responses'][422]['content']['application/problem+json']['code'];

export const declineMessages = {
  INSUFFICIENT_FUNDS: 'The source account had insufficient funds for this transfer.',
  TRANSFER_LIMIT_EXCEEDED: 'The amount exceeded the transfer limit.',
  SAME_ACCOUNT: 'The source and recipient must be different accounts.',
  ACCOUNT_UNAVAILABLE: 'An account could not be used for this transfer. Check the selected account and the recipient reference.',
} satisfies Record<DeclineCode, string>;

export function isDeclineCode(value: string): value is DeclineCode {
  return Object.hasOwn(declineMessages, value);
}

export type TransferResponse =
  | { kind: 'posted'; receipt: TransferReceipt }
  | { kind: 'declined'; code: DeclineCode }
  | { kind: 'unknown'; receiptId?: string }
  | { kind: 'busy' | 'conflict' | 'invalid' | 'unauthenticated' | 'forbidden' | 'not-found' };

export function matchesTransfer(receipt: TransferReceipt, request: TransferRequest) {
  return receipt.sourceAccountId.toLowerCase() === request.sourceAccountId.toLowerCase() &&
    receipt.recipientReference === request.recipientReference && receipt.currency === request.currency &&
    receipt.amountMinor === request.amountMinor;
}

export function interpretTransferResponse(
  request: TransferRequest,
  status: number,
  mediaType: string | undefined,
  body: unknown,
  location: string | null,
): TransferResponse {
  if (status === 201 && mediaType === 'application/json' && isTransferReceipt(body) && matchesTransfer(body, request)) {
    return location === `/api/v1/transfers/${body.transferId}`
      ? { kind: 'posted', receipt: body }
      : location === null ? { kind: 'unknown', receiptId: body.transferId } : { kind: 'unknown' };
  }
  if (mediaType === 'application/problem+json' && isProblem(body) && body.status === status) {
    const { code } = body;
    if (status === 422 && isDeclineCode(code)) return { kind: 'declined', code };
    if (status === 409 && code === 'IDEMPOTENCY_CONFLICT') return { kind: 'conflict' };
    if (status === 503 && code === 'TRANSFER_BUSY') return { kind: 'busy' };
    if (status === 400 && code === 'INVALID_REQUEST') return { kind: 'invalid' };
    if (status === 401 && code === 'UNAUTHORIZED') return { kind: 'unauthenticated' };
    if (status === 403 && code === 'FORBIDDEN') return { kind: 'forbidden' };
    if (status === 404 && code === 'NOT_FOUND') return { kind: 'not-found' };
  }
  return { kind: 'unknown' };
}
