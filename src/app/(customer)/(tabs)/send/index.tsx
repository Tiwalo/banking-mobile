import { useContext } from 'react';

import { CustomerScreen, PreviewContext } from '@/navigation/shell';
import { previewBuild } from '@/auth/runtime';
import { useSession } from '@/auth/use-session';
import { LiveSend } from '@/transfers/send';
import { EmptyState } from '@/ui/feedback-states';

export default function Send() {
  const preview = useContext(PreviewContext);
  const { view } = useSession();
  if (__DEV__ && preview?.active && previewBuild()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Strip synthetic screen content from production bundles.
    const { SendPreview }: typeof import('@/dev/send-preview') = require('@/dev/send-preview');
    return <SendPreview />;
  }
  if (view.status === 'authenticated' && view.transfers) {
    return <LiveSend key={view.transfers.scopeId} session={view} transfers={view.transfers} />;
  }

  return (
    <CustomerScreen>
      <EmptyState title="Sending is unavailable" description="Transfers are unavailable in this build." />
    </CustomerScreen>
  );
}
