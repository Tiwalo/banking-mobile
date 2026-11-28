import { EmptyState } from '@/ui/feedback-states';

export function ActivityUnavailable() {
  return (
    <EmptyState
      title="Activity unavailable"
      description="Transaction history is unavailable in this app."
    />
  );
}
