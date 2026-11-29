import { requireOptionalNativeModule } from 'expo';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { TransferPost } from '@/api/banking-api';

import { createTransferStore } from './store';

type NativeResponse = { status: number; contentType?: string | null; location?: string | null; body: string };
type NativeModule = {
  TransferCall: new () => {
    post(url: string, token: string, key: string, body: string): Promise<NativeResponse>;
    cancel(): void;
  };
};

export function nativeTransfers(apiBase: string) {
  const module = requireOptionalNativeModule<NativeModule>('TiwaloTransferPost');
  const verified = apiBase === process.env.EXPO_PUBLIC_B4_VERIFIED_API_BASE_URL;
  const postsEnabled = verified && !!module && process.env.EXPO_PUBLIC_B4_PAUSE_POST !== '1';
  const secure = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

  const post: TransferPost | undefined = postsEnabled && module ? async (url, token, key, body, signal) => {
    const task = new module.TransferCall();
    const cancel = () => task.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      if (signal.aborted) throw new Error('Transfer canceled');
      const result = await task.post(url, token, key, body);
      return {
        status: result.status,
        headers: { get: name => (name === 'content-type' ? result.contentType : result.location) ?? null },
        text: async () => result.body,
      };
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  } : undefined;

  return {
    post,
    postsEnabled,
    readsEnabled: verified,
    store: createTransferStore({
      read: key => SecureStore.getItemAsync(key, secure),
      write: (key, value) => SecureStore.setItemAsync(key, value, secure),
      remove: key => SecureStore.deleteItemAsync(key, secure),
    }, value => digestStringAsync(CryptoDigestAlgorithm.SHA256, value)),
  };
}
