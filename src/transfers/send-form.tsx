import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, View } from 'react-native';

import type { components } from '@/api/generated/banking';
import type { TransferRequest } from '@/api/transfer-response';
import { maskedAccountReference } from '@/dashboard/account-summary';
import { CustomerScreen } from '@/navigation/shell';
import { StatusBadge } from '@/ui/banking-components';
import { Button } from '@/ui/button';
import { MoneyInput, TextField } from '@/ui/fields';
import { MoneyText } from '@/ui/money-text';
import { TiwaloText } from '@/ui/tiwalo-text';
import { colors, radius, space } from '@/ui/tokens';
import { useAndroidFieldReveal } from '@/ui/use-android-field-reveal';

import { reviewDraft, type DraftErrors, type TransferDraft } from './draft';

const accountStatuses = { ACTIVE: 'Active', FROZEN: 'Frozen', CLOSED: 'Closed' } as const;

export function SendForm({ accounts, draft, setDraft, beginReview, title, feedback, footer, prefix, onLoadMore }: {
  accounts: readonly components['schemas']['Account'][];
  draft: TransferDraft;
  setDraft: Dispatch<SetStateAction<TransferDraft>>;
  beginReview?: (request: TransferRequest) => void;
  title: string;
  feedback?: ReactNode;
  footer?: ReactNode;
  prefix?: ReactNode;
  onLoadMore?: () => void;
}) {
  const [errors, setErrors] = useState<DraftErrors>({});
  const [invalidReviewCount, setInvalidReviewCount] = useState(0);
  const summary = useRef<ComponentRef<typeof View>>(null);
  const { scrollRef, fieldRef: recipientRef, reveal: revealRecipient, onFocus: focusRecipient, onBlur: blurRecipient } = useAndroidFieldReveal();
  const { fieldRef: amountRef, reveal: revealAmount, onFocus: focusAmount, onBlur: blurAmount } = useAndroidFieldReveal(scrollRef);
  const hasActiveSource = accounts.some(account => account.status === 'ACTIVE');

  useFocusEffect(useCallback(() => () => Keyboard.dismiss(), []));

  function edit(field: keyof TransferDraft, value: string) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
  }

  function review() {
    const result = reviewDraft(draft, accounts);
    Keyboard.dismiss();
    if ('request' in result) {
      beginReview?.(result.request);
    } else {
      setErrors(result.errors);
      setInvalidReviewCount(count => count + 1);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }

  const issues = Object.values(errors).filter((issue): issue is string => Boolean(issue));
  const summaryLabel = issues.length ? ['Check these transfer details.', ...issues].join(' ') : '';
  useEffect(() => {
    if (!invalidReviewCount || (process.env.EXPO_OS !== 'ios' && process.env.EXPO_OS !== 'android')) return;
    const frame = requestAnimationFrame(() => {
      if (summary.current) AccessibilityInfo.sendAccessibilityEvent(summary.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, [invalidReviewCount]);

  return (
    <CustomerScreen scrollRef={scrollRef}>
      <TiwaloText accessibilityRole="header" variant="heading">{title}</TiwaloText>
      {prefix}
      {!!summaryLabel && (
        <View ref={summary} accessible accessibilityLabel={summaryLabel} tabIndex={0} aria-live="polite" style={styles.notice}>
          <TiwaloText variant="label" tone="error">Check these transfer details.</TiwaloText>
          {issues.map(issue => <TiwaloText key={issue}>{issue}</TiwaloText>)}
        </View>
      )}
      {feedback}
      {(accounts.length > 0 || onLoadMore) && (
        <View style={styles.group}>
          <TiwaloText accessibilityRole="header" variant="label">Source account</TiwaloText>
          {accounts.map(account => {
            const label = maskedAccountReference(account.accountId);
            const checked = draft.sourceAccountId === account.accountId;
            const eligible = account.status === 'ACTIVE';
            return eligible ? (
              <Button
                key={account.accountId}
                label={checked ? `${label} · Selected` : label}
                variant={checked ? 'primary' : 'secondary'}
                onPress={() => edit('sourceAccountId', account.accountId)}
              />
            ) : (
              <TiwaloText key={account.accountId} variant="caption">{label} · {accountStatuses[account.status]}</TiwaloText>
            );
          })}
          {onLoadMore && <Button label="Load more accounts" variant="secondary" onPress={onLoadMore} />}
          {!!errors.sourceAccountId && <TiwaloText tone="error" variant="caption">{errors.sourceAccountId}</TiwaloText>}
        </View>
      )}
      {hasActiveSource && (
        <>
          <View ref={recipientRef} collapsable={false} onLayout={revealRecipient}>
            <TextField
              label="Recipient reference"
              value={draft.recipientReference}
              onChangeText={value => edit('recipientReference', value)}
              onFocus={focusRecipient}
              onBlur={blurRecipient}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              hint="Use the exact Tiwalo reference provided by the recipient."
              error={errors.recipientReference}
              announceError={false}
            />
          </View>
          <View ref={amountRef} collapsable={false} onLayout={revealAmount}>
            <MoneyInput
              label="Amount"
              value={draft.amount}
              onChangeText={value => edit('amount', value)}
              onFocus={focusAmount}
              onBlur={blurAmount}
              placeholder="0.00"
              error={errors.amount}
              announceError={false}
            />
          </View>
          {beginReview && <Button label="Review transfer" onPress={review} />}
        </>
      )}
      {footer}
    </CustomerScreen>
  );
}

export function ReviewDetails({ request }: { request: TransferRequest }) {
  const reference = request.recipientReference;
  // Reveal spaces, controls, and other potentially invisible Unicode characters without changing the request.
  const characters = /[^!-~]|\\/.test(reference) ? Array.from(reference, character => {
    if (character === '\\') return { visible: '\\\\', spoken: 'backslash' };
    if (/^[!-~]$/.test(character)) return { visible: character, spoken: character };
    const code = character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
    return { visible: `\\u{${code}}`, spoken: character === ' ' ? 'space' : `Unicode ${code}` };
  }) : null;

  return (
    <View style={styles.notice}>
      <TiwaloText variant="label">Amount</TiwaloText>
      <MoneyText minor={request.amountMinor} variant="display" />
      <TiwaloText variant="label">From</TiwaloText>
      <TiwaloText>{maskedAccountReference(request.sourceAccountId)}</TiwaloText>
      <TiwaloText variant="label">Recipient reference</TiwaloText>
      {characters ? (
        <>
          <TiwaloText selectable accessibilityLabel={`Recipient reference: ${characters.map(character => character.spoken).join(' ')}`}>
            {characters.map(character => character.visible).join('')}
          </TiwaloText>
          <TiwaloText variant="caption">Spaces and other Unicode characters are shown as character codes. Backslashes are doubled.</TiwaloText>
        </>
      ) : <TiwaloText selectable>{reference}</TiwaloText>}
    </View>
  );
}

export function AnnouncedHeading({ title, description }: { title: string; description?: string }) {
  useFocusEffect(useCallback(() => {
    if (process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android') {
      AccessibilityInfo.announceForAccessibility(description ? `${title}. ${description}` : title);
    }
  }, [title, description]));

  return (
    <View aria-live="polite" style={styles.group}>
      <TiwaloText accessibilityRole="header" variant="heading">{title}</TiwaloText>
      {description && <TiwaloText>{description}</TiwaloText>}
    </View>
  );
}

const statusLabels = { success: 'Posted', pending: 'Processing', warning: 'Needs attention', error: 'Stopped' } as const;

export function TransferNotice({ title, description, status }: {
  title: string; description?: string; status: keyof typeof statusLabels;
}) {
  return (
    <View style={styles.notice}>
      <AnnouncedHeading title={title} description={description} />
      <StatusBadge label={statusLabels[status]} tone={status} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  notice: {
    gap: space.sm,
    padding: space.md,
    backgroundColor: colors.surface.card,
    borderColor: colors.border.divider,
    borderWidth: 1,
    borderRadius: radius.card,
  },
});
