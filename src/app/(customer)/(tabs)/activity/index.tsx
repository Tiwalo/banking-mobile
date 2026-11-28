import { ActivityUnavailable } from '@/activity/activity-unavailable';
import { CustomerScreen } from '@/navigation/shell';

export default function Activity() {
  return (
    <CustomerScreen>
      <ActivityUnavailable />
    </CustomerScreen>
  );
}
