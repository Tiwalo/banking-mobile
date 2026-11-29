import { maskedAccountReference } from '@/dashboard/account-summary';
import { CustomerScreen } from '@/navigation/shell';
import { ReceiptCard } from '@/ui/banking-components';
import { EmptyState } from '@/ui/feedback-states';

import { useSendPreviewSession } from './send-preview-session';

export { sendReceiptHandle } from './send-preview-data';

const receiptTime = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
});

function maskedRecipient(reference: string) {
  const characters = Array.from(reference);
  const suffix = characters.slice(-4).join('');
  return characters.length > 4 && /^[A-Za-z0-9]{4}$/.test(suffix) ? `Ending in ${suffix}` : '••••';
}

export function SendPreviewReceipt() {
  const { attempt } = useSendPreviewSession();
  const receipt = attempt?.step === 'result' && attempt.outcome.kind === 'posted' ? attempt.outcome.receipt : null;

  return (
    <CustomerScreen aboveTabs>
      {receipt ? (
        <ReceiptCard
          title="Sample transfer receipt"
          minor={receipt.amountMinor}
          reference={receipt.transferId}
          timestampLabel={`${receiptTime.format(new Date(receipt.postedAt))} Philippine time`}
          status={{ label: 'Simulated · Posted', tone: 'success' }}
          details={[
            { label: 'From', value: maskedAccountReference(receipt.sourceAccountId) },
            { label: 'Recipient reference', value: maskedRecipient(receipt.recipientReference) },
          ]}
        />
      ) : <EmptyState title="Receipt unavailable" description="Go back to return to the previous screen." />}
    </CustomerScreen>
  );
}
