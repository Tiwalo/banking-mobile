import { Stack } from 'expo-router';
import { useState } from 'react';

import { useSession } from '@/auth/use-session';
import { AccountSelectionContext, type AccountSelection } from '@/dashboard/account-selection';
import { stackOptions } from '@/navigation/shell';

export const unstable_settings = { anchor: 'index' };

export default function AccountsLayout() {
  const { view } = useSession();
  const [selection, setSelection] = useState<AccountSelection | null>(null);
  if (selection && selection.session !== view) setSelection(null);

  return (
    <AccountSelectionContext.Provider value={{ selection: selection?.session === view ? selection : null, setSelection }}>
      <Stack screenOptions={stackOptions}>
        <Stack.Screen name="index" options={{ title: 'Accounts' }} />
        <Stack.Screen name="details" options={{ title: 'Account details' }} />
        <Stack.Screen name="[accountRef]" options={{ title: 'Account details' }} />
      </Stack>
    </AccountSelectionContext.Provider>
  );
}
