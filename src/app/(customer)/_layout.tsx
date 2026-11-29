import { Stack } from 'expo-router';
import { useContext } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { previewBuild } from '@/auth/runtime';
import { useSession } from '@/auth/use-session';

import { PreviewContext, stackOptions } from '@/navigation/shell';

export const unstable_settings = { anchor: '(tabs)' };

export default function CustomerLayout() {
  const { view } = useSession();
  const preview = useContext(PreviewContext);
  const stack = (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="receipts/details" options={{ title: 'Receipt' }} />
      <Stack.Screen name="receipts/[transferRef]" options={{ title: 'Receipt' }} />
    </Stack>
  );
  if (__DEV__ && preview?.active && previewBuild()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Strip preview state and fixtures from production bundles.
    const { SendPreviewProvider }: typeof import('@/dev/send-preview-session') = require('@/dev/send-preview-session');
    return <SendPreviewProvider>{stack}</SendPreviewProvider>;
  }
  return view.status === 'authenticated' ? <QueryClientProvider client={view.queryClient}>{stack}</QueryClientProvider> : stack;
}
