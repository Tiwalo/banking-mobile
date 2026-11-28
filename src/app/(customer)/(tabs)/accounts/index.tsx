import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { CustomerScreen } from '@/navigation/shell';
import { previewBuild } from '@/auth/runtime';
import { useSession } from '@/auth/use-session';
import { useAccountSelection } from '@/dashboard/account-selection';
import { AccountSummary } from '@/dashboard/account-summary';
import { AccountReadFailure, AccountsFeedback } from '@/dashboard/accounts-feedback';
import { ledgerBalancesEnabled, useOwnedAccounts, type CustomerSession } from '@/dashboard/owned-accounts';
import { Button } from '@/ui/button';

export default function Accounts() {
  const { view } = useSession();
  if (view.status === 'authenticated') return <AuthenticatedAccounts session={view} />;

  if (__DEV__ && previewBuild()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Strip synthetic screen content from production bundles.
    const { AccountsPreview }: typeof import('@/dev/navigation-fixtures') = require('@/dev/navigation-fixtures');
    return <AccountsPreview />;
  }

  return null;
}

function AuthenticatedAccounts({ session }: { session: CustomerSession }) {
  const router = useRouter();
  const { setSelection } = useAccountSelection();
  useFocusEffect(useCallback(() => { setSelection(null); }, [setSelection]));

  const owned = useOwnedAccounts(session);
  const { accounts, canceled, query, firstPage, refresh, loadMore } = owned;
  const showBalances = ledgerBalancesEnabled();
  const canLoadMore = query.hasNextPage;

  return (
    <CustomerScreen>
      <AccountsFeedback {...owned} />
      {accounts.map(account => (
        <AccountSummary
          key={account.accountId}
          account={account}
          showBalance={showBalances}
          onOpen={() => {
            setSelection({ session, accountId: account.accountId });
            router.navigate('/accounts/details');
          }}
        />
      ))}
      {canLoadMore && (query.isFetchNextPageError && !canceled
        ? <AccountReadFailure error={query.error} title="Couldn’t load more accounts" onRetry={() => void loadMore()} />
        : <Button label="Load more accounts" busyLabel="Loading more accounts…" busy={query.isFetchingNextPage} disabled={query.isFetching && !query.isFetchingNextPage}
            variant="secondary" onPress={() => void loadMore()} />)}
      {firstPage && (
        <Button label="Refresh accounts" variant="secondary" onPress={refresh} disabled={query.isFetching} />
      )}
    </CustomerScreen>
  );
}
