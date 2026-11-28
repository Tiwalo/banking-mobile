import { InfiniteQueryObserver } from '@tanstack/react-query';
import { getNetworkStateAsync } from 'expo-network';

import { BankingApiError } from '../src/api/problem';
import { createBankingQueryClient } from '../src/api/query-client';
import { readAccountData } from '../src/dashboard/account-read';
import { discardUnavailableAccount, ledgerBalancesEnabled } from '../src/dashboard/owned-accounts';
import { accountPage, ownedAccount } from './fixtures/banking-api';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));

const apiBase = 'https://api.example/api/v1';

function setTestBalances(configured: string | undefined, verified: string | undefined) {
  if (configured === undefined) delete process.env.EXPO_PUBLIC_BANKING_API_BASE_URL;
  else process.env.EXPO_PUBLIC_BANKING_API_BASE_URL = configured;
  if (verified === undefined) delete process.env.EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL;
  else process.env.EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL = verified;
}

it.each([
  [apiBase, apiBase, true],
  [apiBase, 'https://other.example/api/v1', false],
  [apiBase, undefined, false],
  [undefined, undefined, false],
])('only enables balances for the verified API base (%s, %s)', (configured, verified, enabled) => {
  const previousBase = process.env.EXPO_PUBLIC_BANKING_API_BASE_URL;
  const previousVerifiedBase = process.env.EXPO_PUBLIC_B3_VERIFIED_API_BASE_URL;
  setTestBalances(configured, verified);
  try {
    expect(ledgerBalancesEnabled()).toBe(enabled);
  } finally {
    setTestBalances(previousBase, previousVerifiedBase);
  }
});

it('keeps the original error when the device connectivity check does not settle promptly', async () => {
  const transportError = new BankingApiError('network');
  const late = Promise.withResolvers<Awaited<ReturnType<typeof getNetworkStateAsync>>>();
  jest.mocked(getNetworkStateAsync).mockReturnValueOnce(late.promise);
  jest.useFakeTimers();
  try {
    const read = readAccountData(async () => { throw transportError; });
    const result = expect(read).rejects.toBe(transportError);
    await jest.advanceTimersByTimeAsync(1000);
    await result;
    late.resolve({ isConnected: false });
  } finally {
    jest.useRealTimers();
  }
});

it('keeps an unavailable account out of the cache after a pending page responds', async () => {
  const { client, dispose } = createBankingQueryClient();
  const queryKey = ['owned-accounts', { limit: 20 }] as const;
  const otherAccount = { ...ownedAccount, accountId: '00000000-0000-4000-8000-000000000002', recipientReference: 'rcp_demo_birch' };
  const firstPage = { ...accountPage, accounts: [ownedAccount, otherAccount] };
  const late = Promise.withResolvers<typeof firstPage>();
  const observer = new InfiniteQueryObserver(client, {
    queryKey,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: typeof firstPage) => page.nextCursor,
    queryFn: ({ pageParam }) => pageParam ? late.promise : Promise.resolve(firstPage),
  });

  try {
    await observer.refetch();
    const pendingPage = observer.fetchNextPage();
    discardUnavailableAccount(client, ownedAccount.accountId);
    late.resolve(accountPage);
    await pendingPage;
    expect(client.getQueryData(queryKey)).toEqual({
      pages: [{ ...accountPage, accounts: [otherAccount] }],
      pageParams: [undefined],
    });
  } finally {
    await dispose();
  }
});
