import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';

import {
  accountsForScenario, emptyDraft, runTransferFixture,
  type PreviewOutcome, type PreviewScenario, type TransferDraft, type TransferRequest,
} from './send-preview-data';

type Attempt =
  | { step: 'review' | 'processing'; request: TransferRequest }
  | { step: 'result'; outcome: PreviewOutcome };

function usePreviewState() {
  const [scenario, setScenario] = useState<PreviewScenario>('posted');
  const [draft, setDraft] = useState<TransferDraft>(emptyDraft);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  function chooseScenario(next: PreviewScenario) {
    setScenario(next);
    if (!accountsForScenario(next).some(account => account.accountId === draft.sourceAccountId && account.status === 'ACTIVE')) {
      setDraft(previous => ({ ...previous, sourceAccountId: '' }));
    }
  }

  function confirm() {
    if (attempt?.step !== 'review' || timer.current !== null) return;
    const { request } = attempt;
    timer.current = setTimeout(() => {
      setAttempt({ step: 'result', outcome: runTransferFixture(scenario, request) });
      timer.current = null;
    }, 700);
    setAttempt({ step: 'processing', request });
  }

  return {
    scenario, chooseScenario, draft, setDraft, attempt, confirm,
    beginReview: (request: TransferRequest) => setAttempt({ step: 'review', request }),
    editDetails: () => setAttempt(null),
    startNewPreview: () => {
      setDraft(emptyDraft);
      setAttempt(null);
    },
  };
}

const SendPreviewContext = createContext<ReturnType<typeof usePreviewState> | null>(null);

export function SendPreviewProvider({ children }: PropsWithChildren) {
  return <SendPreviewContext.Provider value={usePreviewState()}>{children}</SendPreviewContext.Provider>;
}

export function useSendPreviewSession() {
  const session = useContext(SendPreviewContext);
  if (!session) throw new Error('Send requires an active development preview.');
  return session;
}
