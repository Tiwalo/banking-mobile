import { useQuery } from '@tanstack/react-query';

import { BankingApiError } from '@/api/problem';
import { useSession } from '@/auth/use-session';
import { maskedAccountReference } from '@/dashboard/account-summary';
import type { CustomerSession } from '@/dashboard/owned-accounts';
import { CustomerScreen } from '@/navigation/shell';
import { ReceiptCard } from '@/ui/banking-components';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback-states';

const receiptTime = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
});

export default function TransferReceiptDetails() {
  const { view } = useSession();
  const id = view.status === 'authenticated' ? view.transfers?.selectedReceipt() : undefined;
  return (
    <CustomerScreen aboveTabs>
      {view.status === 'authenticated' && id
        ? <SelectedReceipt key={id} id={id} session={view} />
        : <Unavailable />}
    </CustomerScreen>
  );
}

function SelectedReceipt({ id, session }: { id: string; session: CustomerSession }) {
  const query = useQuery({
    queryKey: ['transfer-receipt', id],
    queryFn: ({ signal }) => session.reads.getTransferReceipt(id, signal),
    gcTime: 0,
    refetchOnMount: 'always',
  }, session.queryClient);
  if (query.isFetching || query.isPending) return <LoadingState title="Loading receipt…" />;
  if (query.isError) {
    if (query.error instanceof BankingApiError && [400, 403, 404].includes(query.error.status ?? 0)) return <Unavailable />;
    return <ErrorState title="Couldn’t load receipt" onRetry={() => void query.refetch()} />;
  }
  const receipt = query.data;
  const reference = Array.from(receipt.recipientReference);
  const suffix = reference.slice(-4).join('');
  const time = new Date(receipt.postedAt);
  const timestampLabel = Number.isFinite(time.getTime())
    ? `${receiptTime.format(time)} Philippine time`
    : receipt.postedAt;
  return (
    <ReceiptCard
      title="Simulated transfer receipt"
      minor={receipt.amountMinor}
      reference={maskedAccountReference(receipt.transferId)}
      timestampLabel={timestampLabel}
      status={{ label: 'Simulated · Posted', tone: 'success' }}
      details={[
        { label: 'From', value: maskedAccountReference(receipt.sourceAccountId) },
        { label: 'Recipient reference', value: reference.length > 4 && /^[A-Za-z0-9]{4}$/.test(suffix) ? `Ending in ${suffix}` : '••••' },
      ]}
    />
  );
}

function Unavailable() {
  return <EmptyState title="Receipt unavailable" description="Open a confirmed receipt from Send." />;
}
