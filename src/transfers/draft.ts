import type { components } from '@/api/generated/banking';
import { isRecipientReference, isTransferRequest } from '@/api/generated/validate.cjs';
import type { TransferRequest } from '@/api/transfer-response';
import { parsePesoDraft } from '@/ui/php-money';

type Account = components['schemas']['Account'];

export type TransferDraft = { sourceAccountId: string; recipientReference: string; amount: string };
export type DraftErrors = Partial<Record<keyof TransferDraft, string>>;
export const emptyDraft: TransferDraft = { sourceAccountId: '', recipientReference: '', amount: '' };

export function reviewDraft(draft: TransferDraft, accounts: readonly Account[]):
  { request: TransferRequest } | { errors: DraftErrors } {
  const source = accounts.find(account => account.accountId === draft.sourceAccountId && account.status === 'ACTIVE');
  const errors: DraftErrors = {};
  if (!source) errors.sourceAccountId = 'Select an active source account.';

  // In Unicode mode this range matches isolated surrogates, which the server cannot encode as UTF-8.
  if (!isRecipientReference(draft.recipientReference) || /[\uD800-\uDFFF]/u.test(draft.recipientReference)) {
    errors.recipientReference = 'Enter a valid recipient reference of 1 to 128 characters.';
  } else if (draft.recipientReference === source?.recipientReference) {
    errors.recipientReference = 'Enter a recipient reference for a different account.';
  }

  const amountMinor = parsePesoDraft(draft.amount);
  if (!amountMinor || amountMinor === '0') {
    errors.amount = 'Enter a positive PHP amount with up to two decimal places and within the supported range.';
  }

  if (Object.keys(errors).length > 0) return { errors };

  const request = { sourceAccountId: draft.sourceAccountId, recipientReference: draft.recipientReference, currency: 'PHP', amountMinor };
  return isTransferRequest(request) ? { request } : { errors: { sourceAccountId: 'Select a valid source account.' } };
}
