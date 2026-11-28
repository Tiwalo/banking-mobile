import { AccountCard } from '@/ui/banking-components';
import { Button } from '@/ui/button';

import type { OwnedAccount } from './owned-accounts';

const statuses = {
  ACTIVE: { label: 'Active', tone: 'success' },
  FROZEN: { label: 'Frozen', tone: 'warning' },
  CLOSED: { label: 'Closed', tone: 'info' },
} as const;

export function maskedAccountReference(accountId: OwnedAccount['accountId']) {
  return `Account ending in ${accountId.slice(-4)}`;
}

type Props = {
  account: OwnedAccount;
  showBalance: boolean;
  onOpen?: () => void;
};

export function AccountSummary({ account, showBalance, onOpen }: Props) {
  const maskedReference = maskedAccountReference(account.accountId);
  return (
    <AccountCard
      label="Deposit account"
      maskedReference={maskedReference}
      status={statuses[account.status]}
      balance={showBalance
        ? { label: 'Available balance', minor: account.availableBalanceMinor }
        : { label: 'Available balance', amountState: 'Balance unavailable' }}
      action={onOpen && <Button label={`View details for ${maskedReference.toLowerCase()}`} variant="secondary" onPress={onOpen} />}
    />
  );
}
