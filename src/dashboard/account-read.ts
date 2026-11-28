import { getNetworkStateAsync } from 'expo-network';

import { BankingApiError } from '@/api/problem';

async function deviceIsOffline(): Promise<boolean> {
  // The iOS probe can report disconnected when its own five-second timeout expires.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const state = await Promise.race([
      getNetworkStateAsync(),
      new Promise<undefined>(resolve => { timer = setTimeout(resolve, 1000); }),
    ]);
    return state?.isConnected === false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function readAccountData<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof BankingApiError && (error.kind === 'network' || error.kind === 'timeout')) {
      if (await deviceIsOffline()) throw new BankingApiError('offline');
    }
    throw error;
  }
}
