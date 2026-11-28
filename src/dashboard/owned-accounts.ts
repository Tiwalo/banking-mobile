import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';

import type { components } from '@/api/generated/banking';
import { BankingApiError } from '@/api/problem';
import type { SessionView } from '@/auth/session';

import { readAccountData } from './account-read';

export type CustomerSession = Extract<SessionView, { status: 'authenticated' }>;
export type OwnedAccount = components['schemas']['Account'];
type AccountPage = Awaited<ReturnType<CustomerSession['reads']['listAccounts']>>;

const queryKey = ['owned-accounts', { limit: 20 }] as const;

export function discardUnavailableAccount(queryClient: CustomerSession['queryClient'], accountId: OwnedAccount['accountId']) {
  const filters = { queryKey, exact: true };
  const wasFetching = queryClient.getQueryState(queryKey)?.fetchStatus === 'fetching';
  // A pending page can otherwise restore the earlier pages it captured before the denial.
  void queryClient.cancelQueries(filters);
  const data = queryClient.getQueryData<InfiniteData<AccountPage, string | undefined>>(queryKey);
  if (!data) {
    if (wasFetching) void queryClient.refetchQueries({ ...filters, type: 'active' });
    return;
  }

  const unavailableId = accountId.toLowerCase();
  queryClient.setQueryData(queryKey, {
    ...data,
    pages: data.pages.map(page => ({
      ...page,
      accounts: page.accounts.filter(account => account.accountId.toLowerCase() !== unavailableId),
    })),
  });
}

export function useOwnedAccounts({ reads, queryClient }: CustomerSession) {
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      readAccountData(() => reads.listAccounts({ limit: queryKey[1].limit, cursor: pageParam }, signal)),
    getNextPageParam: page => page.nextCursor,
    refetchOnMount: false,
    retryOnMount: false,
  });

  const canceled = query.error instanceof BankingApiError && query.error.kind === 'canceled';
  const firstPage = query.data?.pages[0];

  function refresh() {
    if (queryClient.getQueryState(queryKey)?.fetchStatus === 'fetching') return;
    void queryClient.resetQueries({ queryKey, exact: true });
  }

  async function loadMore() {
    if (!query.hasNextPage || queryClient.getQueryState(queryKey)?.fetchStatus === 'fetching') return;
    try {
      await query.fetchNextPage({ cancelRefetch: false, throwOnError: true });
    } catch (error) {
      if (error instanceof BankingApiError && error.kind === 'invalid-request' && error.status === 400) {
        refresh();
      }
      // Other failures stay in the query state so the customer can retry the page.
    }
  }

  return {
    query, firstPage, canceled, refresh, loadMore,
    accounts: query.data?.pages.flatMap(page => page.accounts) ?? [],
  };
}

export function ledgerBalancesEnabled() {
  const apiBase = process.env.EXPO_PUBLIC_BANKING_API_BASE_URL;
  return Boolean(apiBase && apiBase === process.env.EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL);
}
