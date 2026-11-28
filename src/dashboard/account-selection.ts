import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';

import type { CustomerSession, OwnedAccount } from './owned-accounts';

export type AccountSelection = { session: CustomerSession; accountId: OwnedAccount['accountId'] };

export const AccountSelectionContext = createContext<{
  selection: AccountSelection | null;
  setSelection: Dispatch<SetStateAction<AccountSelection | null>>;
} | null>(null);

export function useAccountSelection() {
  const context = useContext(AccountSelectionContext);
  if (!context) throw new Error('Account selection requires the Accounts stack.');
  return context;
}
