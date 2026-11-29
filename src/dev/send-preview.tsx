import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CustomerScreen } from '@/navigation/shell';
import { AnnouncedHeading, ReviewDetails, SendForm, TransferNotice } from '@/transfers/send-form';
import { Button } from '@/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback-states';
import { MoneyText } from '@/ui/money-text';
import { TiwaloText } from '@/ui/tiwalo-text';
import { space } from '@/ui/tokens';

import { accountsForScenario, previewScenarios, sendReceiptHandle, type PreviewOutcome, type PreviewScenario } from './send-preview-data';
import { useSendPreviewSession } from './send-preview-session';

const scenarioOptions = Object.keys(previewScenarios) as PreviewScenario[];

export function SendPreview() {
  const { attempt, confirm, editDetails } = useSendPreviewSession();

  if (attempt?.step === 'result') {
    return <CustomerScreen><TransferResult outcome={attempt.outcome} /></CustomerScreen>;
  }

  if (attempt) {
    const processing = attempt.step === 'processing';
    return (
      <CustomerScreen>
        {processing
          ? <TransferNotice title="Processing simulated transfer" status="pending" />
          : <AnnouncedHeading title="Review simulated transfer" />}
        <ReviewDetails request={attempt.request} />
        {!processing && (
          <>
            <Button label="Confirm simulated transfer" onPress={confirm} />
            <Button label="Edit details" variant="secondary" onPress={editDetails} />
          </>
        )}
      </CustomerScreen>
    );
  }

  return <DraftScreen />;
}

function DraftScreen() {
  const { draft, setDraft, scenario, chooseScenario, beginReview } = useSendPreviewSession();
  const [showScenarios, setShowScenarios] = useState(false);
  const accounts = accountsForScenario(scenario);
  return (
    <SendForm
      key={scenario}
      accounts={accounts}
      draft={draft}
      setDraft={setDraft}
      beginReview={beginReview}
      title="Send simulated money"
      feedback={(
        <>
          {scenario === 'loading' && (
            <>
              <LoadingState title="Loading sample accounts…" />
              <Button label="Load sample accounts" onPress={() => chooseScenario('posted')} variant="secondary" />
            </>
          )}
          {scenario === 'readFailure' && <ErrorState title="Couldn’t load sample accounts" onRetry={() => chooseScenario('posted')} />}
          {scenario === 'empty' && <EmptyState title="No sample accounts" />}
          {scenario === 'ineligible' && <EmptyState title="No active source accounts" description="Choose a preview with an active Tiwalo deposit account." />}
        </>
      )}
      footer={(
        <View style={{ gap: space.sm }}>
          <TiwaloText variant="caption">Preview scenario · {previewScenarios[scenario]}</TiwaloText>
          <Button label={showScenarios ? 'Hide preview scenarios' : 'Choose preview scenario'} variant="secondary" onPress={() => setShowScenarios(!showScenarios)} />
          {showScenarios && scenarioOptions.map(option => (
            <Button key={option} label={previewScenarios[option]} variant="secondary" onPress={() => {
              chooseScenario(option);
              setShowScenarios(false);
            }} />
          ))}
        </View>
      )}
    />
  );
}

function TransferResult({ outcome }: { outcome: PreviewOutcome }) {
  const router = useRouter();
  const { editDetails, startNewPreview } = useSendPreviewSession();
  switch (outcome.kind) {
    case 'posted':
      return (
        <>
          <TransferNotice title="Simulated transfer posted" status="success" />
          <MoneyText minor={outcome.receipt.amountMinor} variant="display" />
          <Button label="View sample receipt" onPress={() => router.push({ pathname: '/receipts/[transferRef]', params: { transferRef: sendReceiptHandle } })} />
          <Button label="Start new preview" variant="secondary" onPress={startNewPreview} />
        </>
      );
    case 'declined':
      return (
        <>
          <TransferNotice title="Transfer declined" description={`${outcome.message} No money was sent in this scenario.`} status="error" />
          <Button label="Edit details" variant="secondary" onPress={editDetails} />
        </>
      );
    case 'blocked':
      return <TransferNotice title="Transfer access unavailable" description={outcome.message} status="error" />;
    case 'conflict':
      return <TransferNotice title="Transfer conflict" description="The original attempt needs investigation. Do not start a replacement transfer." status="warning" />;
    case 'unknown':
      return <TransferNotice title="Transfer outcome unknown" description="The original transfer may have gone through. Resolve it before starting another transfer. Recovery is unavailable in this preview." status="warning" />;
  }
}
