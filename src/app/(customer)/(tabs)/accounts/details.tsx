import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { ActivityUnavailable } from '@/activity/activity-unavailable';
import { BankingApiError } from '@/api/problem';
import { useSession } from '@/auth/use-session';
import { readAccountData } from '@/dashboard/account-read';
import { useAccountSelection, type AccountSelection } from '@/dashboard/account-selection';
import { AccountSummary } from '@/dashboard/account-summary';
import { AccountReadFailure } from '@/dashboard/accounts-feedback';
import { discardUnavailableAccount, ledgerBalancesEnabled } from '@/dashboard/owned-accounts';
import { CustomerScreen } from '@/navigation/shell';
import { Button } from '@/ui/button';
import { EmptyState, LoadingState } from '@/ui/feedback-states';
import { TiwaloText } from '@/ui/tiwalo-text';

export default function AccountDetails() {
  const { view } = useSession();
  const { selection } = useAccountSelection();

  return (
    <CustomerScreen>
      {selection?.session === view
        ? <SelectedAccount key={selection.accountId} {...selection} />
        : <AccountUnavailable />}
    </CustomerScreen>
  );
}

function SelectedAccount({ accountId, session: { reads, queryClient } }: AccountSelection) {
  const queryKey = ['owned-account', accountId] as const;
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await readAccountData(() => reads.getAccount(accountId, signal));
      } catch (error) {
        if (!signal.aborted && error instanceof BankingApiError && error.status === 404) {
          discardUnavailableAccount(queryClient, accountId);
        }
        throw error;
      }
    },
    gcTime: 0,
    refetchOnMount: 'always',
  }, queryClient);

  function refresh() {
    if (queryClient.getQueryState(queryKey)?.fetchStatus === 'fetching') return;
    void queryClient.resetQueries({ queryKey, exact: true });
  }

  if (query.isFetching || query.isPending) return <LoadingState title="Loading account…" />;
  if (query.error instanceof BankingApiError) {
    if (query.error.status === 400 || query.error.status === 404) return <AccountUnavailable />;
    if (query.error.kind === 'canceled') return null;
  }
  if (query.isError) {
    return <AccountReadFailure error={query.error} title="Couldn’t load account" onRetry={refresh} />;
  }

  return (
    <>
      <AccountSummary account={query.data} showBalance={ledgerBalancesEnabled()} />
      <TiwaloText>Currency {query.data.currency}</TiwaloText>
      <Button label="Refresh account" variant="secondary" onPress={refresh} />
      <ActivityUnavailable />
    </>
  );
}

function AccountUnavailable() {
  const router = useRouter();
  return (
    <>
      <EmptyState title="Account unavailable" />
      <Button label="Back to Accounts" variant="secondary" onPress={() => router.dismissTo('/accounts')} />
    </>
  );
}
