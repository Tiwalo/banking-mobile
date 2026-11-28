import { BankingApiError } from '@/api/problem';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback-states';

import type { useOwnedAccounts } from './owned-accounts';

type Props = Pick<ReturnType<typeof useOwnedAccounts>, 'query' | 'firstPage' | 'canceled' | 'refresh' | 'accounts'>;

export function AccountsFeedback({ query, firstPage, canceled, refresh, accounts }: Props) {
  if (firstPage) {
    if (accounts.length === 0 && !query.hasNextPage) {
      return <EmptyState title="No accounts yet" />;
    }
    return null;
  }
  if (canceled) return null;
  if (query.isPending) return <LoadingState title="Loading accounts…" />;
  return <AccountReadFailure error={query.error} title="Couldn’t load accounts" onRetry={refresh} />;
}

export function AccountReadFailure({ error, title, onRetry }: { error: unknown; title: string; onRetry: () => void }) {
  if (error instanceof BankingApiError && error.kind === 'offline') {
    return <ErrorState title="You’re offline" description="Reconnect and try again." onRetry={onRetry} />;
  }
  return <ErrorState title={title} onRetry={onRetry} />;
}
