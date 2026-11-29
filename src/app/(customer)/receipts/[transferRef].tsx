import { useLocalSearchParams } from 'expo-router';
import { useContext } from 'react';

import { CustomerScreen, PreviewContext } from '@/navigation/shell';
import { previewBuild } from '@/auth/runtime';
import { EmptyState } from '@/ui/feedback-states';

export default function Receipt() {
  const { transferRef } = useLocalSearchParams<{ transferRef: string }>();
  const preview = useContext(PreviewContext);

  if (__DEV__ && preview?.active && previewBuild()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Strip synthetic screen content from production bundles.
    const { transferFixtureRef, SampleReceipt }: typeof import('@/dev/navigation-fixtures') = require('@/dev/navigation-fixtures');
    if (transferRef === transferFixtureRef) {
      return <CustomerScreen aboveTabs><SampleReceipt /></CustomerScreen>;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Strip synthetic transfer receipts from production bundles.
    const { sendReceiptHandle, SendPreviewReceipt }: typeof import('@/dev/send-preview-receipt') = require('@/dev/send-preview-receipt');
    if (transferRef === sendReceiptHandle) return <SendPreviewReceipt />;
  }

  return (
    <CustomerScreen aboveTabs>
      <EmptyState title="Receipt unavailable" description="Go back to return to the previous screen." />
    </CustomerScreen>
  );
}
