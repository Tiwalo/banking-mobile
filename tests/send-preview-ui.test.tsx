import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import Send from '../src/app/(customer)/(tabs)/send';
import { PreviewContext } from '../src/navigation/shell';
import * as fixtures from '../src/dev/send-preview-data';
import { SendPreviewReceipt } from '../src/dev/send-preview-receipt';
import { SendPreviewProvider } from '../src/dev/send-preview-session';
import { SendPreview } from '../src/dev/send-preview';

jest.mock('expo-router', () => ({
  useFocusEffect: jest.requireActual('react').useEffect,
  useRouter: () => ({ push: jest.fn() }),
}));

jest.setTimeout(45_000);

const metrics = {
  frame: { x: 0, y: 0, width: 375, height: 667 },
  insets: { top: 40, right: 0, bottom: 20, left: 0 },
};

async function renderPreview() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SendPreviewProvider><SendPreview /></SendPreviewProvider>
    </SafeAreaProvider>,
  );
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
}

async function enterDraft() {
  await press('Account ending in 0101');
  await fireEvent.changeText(screen.getByLabelText('Recipient reference'), ' rcp_DemoBirch ');
  await fireEvent.changeText(screen.getByLabelText('Amount, in Philippine pesos'), '125,50');
}

async function chooseScenario(label: string) {
  await press('Choose preview scenario');
  await press(label);
}

afterEach(() => jest.restoreAllMocks());

it('surfaces an accessible validation summary and requires review after any edit', async () => {
  await renderPreview();
  await press('Review transfer');
  expect(screen.getByLabelText(/Check these transfer details.*Select an active source account/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Confirm simulated transfer' })).toBeNull();

  await enterDraft();
  await press('Review transfer');
  expect(screen.getByText('Review simulated transfer')).toBeOnTheScreen();
  expect(screen.getByText('₱125.50')).toBeOnTheScreen();
  expect(screen.getByText('\\u{0020}rcp_DemoBirch\\u{0020}')).toBeOnTheScreen();

  await press('Edit details');
  await fireEvent.changeText(screen.getByLabelText('Amount, in Philippine pesos'), '0.01');
  expect(screen.queryByRole('button', { name: 'Confirm simulated transfer' })).toBeNull();
  await press('Review transfer');
  expect(screen.getByText('₱0.01')).toBeOnTheScreen();
  expect(screen.queryByText('₱125.50')).toBeNull();
});

it('locks confirmation before the first render and exposes only the matching posted fixture', async () => {
  const run = jest.spyOn(fixtures, 'runTransferFixture');
  await renderPreview();
  await enterDraft();
  await press('Review transfer');
  const confirm = screen.getByRole('button', { name: 'Confirm simulated transfer' });
  let completeFixture: (() => void) | undefined;
  const realSetTimeout = globalThis.setTimeout;
  const schedule = jest.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay, ...args) => {
    if (delay !== 700 || typeof callback !== 'function') return realSetTimeout(callback, delay, ...args);
    completeFixture = () => callback(...args);
    return realSetTimeout(() => {}, 0);
  });
  // Dispatch twice before React has committed the processing screen.
  await act(async () => {
    await fireEvent.press(confirm);
    await fireEvent.press(confirm);
  });
  expect(screen.getByText('Processing simulated transfer')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'View sample receipt' })).toBeNull();
  expect(schedule.mock.calls.filter(([, delay]) => delay === 700)).toHaveLength(1);
  await act(() => completeFixture?.());
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith('posted', {
    sourceAccountId: fixtures.previewAccounts[0].accountId, recipientReference: ' rcp_DemoBirch ', currency: 'PHP', amountMinor: '12550',
  });
  expect(screen.getByText('Simulated transfer posted')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'View sample receipt' })).toBeOnTheScreen();
});

it('renders a nonblank, accessible representation of an invisible reference', async () => {
  await renderPreview();
  await enterDraft();
  await fireEvent.changeText(screen.getByLabelText('Recipient reference'), ' \u200B');
  await press('Review transfer');
  expect(screen.getByText('\\u{0020}\\u{200B}')).toBeOnTheScreen();
  expect(screen.getByLabelText('Recipient reference: space Unicode 200B')).toBeOnTheScreen();
});

it('shows a definite decline with corrective guidance and no receipt', async () => {
  await renderPreview();
  await chooseScenario('Decline · Insufficient funds');
  await enterDraft();
  await press('Review transfer');
  await press('Confirm simulated transfer');
  await screen.findByText('Transfer declined', {}, { timeout: 3000 });
  expect(screen.getByRole('header', { name: 'Transfer declined' })).toBeOnTheScreen();
  expect(screen.getByText(/insufficient funds for this transfer/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'View sample receipt' })).toBeNull();
  await press('Edit details');
  expect(screen.getByRole('button', { name: 'Review transfer' })).toBeOnTheScreen();
});

it('retains an unknown outcome when Send is remounted in the same preview session', async () => {
  function tree(showSend: boolean) {
    return (
      <SafeAreaProvider initialMetrics={metrics}>
        <SendPreviewProvider>{showSend ? <SendPreview /> : <SendPreviewReceipt />}</SendPreviewProvider>
      </SafeAreaProvider>
    );
  }
  const { rerender } = await render(tree(true));
  await chooseScenario('Unknown · Timeout');
  await enterDraft();
  await press('Review transfer');
  await press('Confirm simulated transfer');
  await screen.findByText('Transfer outcome unknown', {}, { timeout: 3000 });
  expect(screen.getByRole('header', { name: 'Transfer outcome unknown' })).toBeOnTheScreen();
  expect(screen.getByText(/Resolve it before starting another transfer/)).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
  await rerender(tree(false));
  expect(screen.getByText('Receipt unavailable')).toBeOnTheScreen();
  await rerender(tree(true));
  expect(screen.getByText('Transfer outcome unknown')).toBeOnTheScreen();
  await rerender(<></>);
  await rerender(tree(true));
  expect(screen.getByText('Send simulated money')).toBeOnTheScreen();
  expect(screen.queryByText('Transfer outcome unknown')).toBeNull();
});

it('clears a source that becomes ineligible and supports retrying a fixture read failure', async () => {
  await renderPreview();
  await press('Account ending in 0101');
  await chooseScenario('Accounts · No active accounts');
  expect(screen.getByText('No active source accounts')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Review transfer' })).toBeNull();

  await chooseScenario('Accounts · Read failure');
  expect(screen.getByText('Couldn’t load sample accounts')).toBeOnTheScreen();
  await press('Try again');
  expect(screen.getByRole('button', { name: 'Account ending in 0101' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Account ending in 0101 · Selected' })).toBeNull();
});

it.each(['production', 'api-configured', 'oidc-configured'] as const)('keeps customer Send unavailable when %s', async build => {
  const env = globalThis as typeof globalThis & { __DEV__: boolean };
  const original = env.__DEV__;
  const variables = process.env;
  try {
    env.__DEV__ = build !== 'production';
    process.env = { ...variables, EXPO_PUBLIC_NAVIGATION_PREVIEW: '1' };
    delete process.env.EXPO_PUBLIC_BANKING_API_BASE_URL;
    delete process.env.EXPO_PUBLIC_OIDC_ISSUER;
    delete process.env.EXPO_PUBLIC_OIDC_CLIENT_ID;
    if (build === 'api-configured') process.env.EXPO_PUBLIC_BANKING_API_BASE_URL = 'https://api.example/api/v1';
    if (build === 'oidc-configured') process.env.EXPO_PUBLIC_OIDC_ISSUER = 'https://issuer.example';

    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <PreviewContext.Provider value={{ active: true, setActive: jest.fn() }}><Send /></PreviewContext.Provider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText('Sending is unavailable')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Review transfer' })).toBeNull();
  } finally {
    env.__DEV__ = original;
    process.env = variables;
  }
});
