import { useRouter } from 'expo-router';
import { useState, useSyncExternalStore, type Dispatch, type ReactNode, type SetStateAction } from 'react';

import { declineMessages, type TransferRequest } from '@/api/transfer-response';
import { useSession } from '@/auth/use-session';
import { AccountReadFailure } from '@/dashboard/accounts-feedback';
import { useOwnedAccounts, type CustomerSession } from '@/dashboard/owned-accounts';
import { CustomerScreen } from '@/navigation/shell';
import { Button } from '@/ui/button';
import { EmptyState, LoadingState } from '@/ui/feedback-states';
import { TiwaloText } from '@/ui/tiwalo-text';

import type { ReviewedTransfer, TransferAttempt, TransferView } from './attempt';
import { emptyDraft, type TransferDraft } from './draft';
import { AnnouncedHeading, ReviewDetails, SendForm, TransferNotice } from './send-form';
import type { SettledTransfer } from './store';

export function LiveSend({ session, transfers }: { session: CustomerSession; transfers: TransferAttempt }) {
  const state = useSyncExternalStore(transfers.subscribe, transfers.snapshot, transfers.snapshot);
  const router = useRouter();
  const { switchAccount } = useSession();
  const [draft, setDraft] = useState(emptyDraft);
  const [review, setReview] = useState<ReviewedTransfer>();
  const [editing, setEditing] = useState(false);
  const [dismissedResult, setDismissedResult] = useState<SettledTransfer>();

  function showReceipt() {
    if (transfers.selectReceipt()) router.push('/receipts/details');
  }

  if (state.kind === 'loading') {
    return <CustomerScreen><LoadingState title="Checking for an unfinished transfer…" /></CustomerScreen>;
  }
  if (state.kind === 'storage') {
    return (
      <CustomerScreen>
        <TransferNotice title="Transfer recovery unavailable" status="warning"
          description="We couldn’t read secure transfer data. Check again or contact Tiwalo support before sending." />
        <Button label="Check secure storage again" onPress={() => void transfers.retryStorage()} />
      </CustomerScreen>
    );
  }
  if (state.kind === 'processing') {
    return (
      <CustomerScreen>
        <TransferNotice title="Checking simulated transfer" status="pending" />
        <ReviewDetails request={state.request} />
      </CustomerScreen>
    );
  }
  if (state.kind === 'unresolved') {
    const status = (
      <PendingResult state={state} transfers={transfers} signInAgain={switchAccount} />
    );
    if (editing) {
      return <LiveDraft session={session} draft={draft} setDraft={setDraft} prefix={(
        <>
          {status}
          <Button label="Hide draft" variant="secondary" onPress={() => setEditing(false)} />
        </>
      )} />;
    }
    return (
      <CustomerScreen>
        {status}
        <Button label="Edit draft" variant="secondary" onPress={() => setEditing(true)} />
      </CustomerScreen>
    );
  }
  if (state.kind === 'settled' && (dismissedResult !== state.result || state.storageIssue)) {
    let result: ReactNode = <TransferNotice title="Transfer request rejected" status="error"
      description="The service could not accept the reviewed details." />;
    if (state.result.state === 'posted') {
      result = (
        <>
          <TransferNotice title="Simulated transfer posted" status="success" />
          {transfers.readsEnabled && <Button label="View receipt" onPress={showReceipt} />}
        </>
      );
    } else if (state.result.state === 'declined') {
      result = <TransferNotice title="Transfer declined" status="error"
        description={`${declineMessages[state.result.code]} No simulated money was sent.`} />;
    }
    return (
      <CustomerScreen>
        {result}
        {state.storageIssue ? <StorageNotice transfers={transfers} /> : transfers.postsEnabled &&
          <Button label="Start a new transfer" variant="secondary" onPress={() => {
            if (state.result.state === 'posted') setDraft(emptyDraft);
            setDismissedResult(state.result);
          }} />}
      </CustomerScreen>
    );
  }
  if (!transfers.postsEnabled) {
    return <CustomerScreen><EmptyState title="Sending is unavailable" description="Transfers are unavailable in this build." /></CustomerScreen>;
  }
  if (review) {
    return (
      <CustomerScreen>
        <AnnouncedHeading title="Review simulated transfer" />
        <ReviewDetails request={review.request} />
        <Button label="Confirm simulated transfer" onPress={() => {
          setEditing(false);
          setDismissedResult(undefined);
          setReview(undefined);
          void review.confirm();
        }} />
        <Button label="Edit details" variant="secondary" onPress={() => {
          review.discard();
          setReview(undefined);
        }} />
      </CustomerScreen>
    );
  }
  return <LiveDraft session={session} draft={draft} setDraft={setDraft}
    beginReview={request => setReview(transfers.review(request))} />;
}

function LiveDraft({ session, draft, setDraft, beginReview, prefix }: {
  session: CustomerSession;
  draft: TransferDraft;
  setDraft: Dispatch<SetStateAction<TransferDraft>>;
  beginReview?: (request: TransferRequest) => void;
  prefix?: ReactNode;
}) {
  const { accounts, query, refresh, loadMore } = useOwnedAccounts(session);
  const feedback = query.isPending ? <LoadingState title="Loading source accounts…" />
    : query.isError ? <AccountReadFailure error={query.error} title="Couldn’t load source accounts" onRetry={refresh} />
    : !accounts.some(account => account.status === 'ACTIVE') && !query.hasNextPage
      ? <EmptyState title="No active source accounts" /> : undefined;
  return (
    <SendForm title="Send simulated money" accounts={accounts} draft={draft} setDraft={setDraft} prefix={prefix}
      beginReview={query.isError ? undefined : beginReview} feedback={feedback}
      onLoadMore={query.hasNextPage && !query.isFetching ? () => void loadMore() : undefined} />
  );
}

function StorageNotice({ transfers }: { transfers: TransferAttempt }) {
  return (
    <>
      <TiwaloText>We couldn’t save the transfer state. Check secure storage before sending again.</TiwaloText>
      <Button label="Retry saving transfer state" variant="secondary" onPress={() => void transfers.retryStorage()} />
    </>
  );
}

function PendingResult({ state, transfers, signInAgain }: {
  state: Extract<TransferView, { kind: 'unresolved' }>;
  transfers: TransferAttempt;
  signInAgain?: () => Promise<void>;
}) {
  if (state.status === 'conflict') {
    return (
      <>
        <TransferNotice title="Transfer conflict" status="warning"
          description="Contact Tiwalo support about the original transfer before sending again." />
        <ReviewDetails request={state.request} />
        {state.storageIssue && <StorageNotice transfers={transfers} />}
      </>
    );
  }
  const busy = state.status === 'busy';
  return (
    <>
      <TransferNotice title={busy ? 'Transfer service busy' : 'Transfer outcome unknown'} status="warning"
        description="The original transfer may have gone through. Resolve it before sending again." />
      <ReviewDetails request={state.request} />
      {state.storageIssue ? <StorageNotice transfers={transfers} /> : (
        <>
          {state.access === 'unauthenticated' && (
            <Button label="Sign in again" onPress={() => void signInAgain?.()} />
          )}
          {(state.access === 'forbidden' || state.access === 'not-found') &&
            <TiwaloText>Access to the original transfer is unavailable. Contact Tiwalo support for help.</TiwaloText>}
          {state.lookupFailed && <TiwaloText>The receipt check couldn’t confirm a result.</TiwaloText>}
          {state.canLookUp && !state.access &&
            <Button label="Check original receipt" onPress={() => void transfers.lookUp(state)} />}
          {transfers.postsEnabled && !state.access && (!state.canLookUp || state.lookupFailed) && (
            <>
              <TiwaloText>Retrying may complete the original transfer if it never reached the bank.</TiwaloText>
              <Button label="Retry original transfer" onPress={() => void transfers.replay(state)} />
            </>
          )}
          {!transfers.postsEnabled && <TiwaloText>Transfer submissions are currently paused.</TiwaloText>}
        </>
      )}
    </>
  );
}
