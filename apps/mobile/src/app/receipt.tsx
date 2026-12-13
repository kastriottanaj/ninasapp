import { useQuery } from '@tanstack/react-query';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getReceipt } from '@/api/client';
import { useMenu } from '@/api/queries';
import type { OrderStatus } from '@/api/types';
import { Icon } from '@/components/Icon';
import { StickyFooter } from '@/components/StickyFooter';
import { Button, Notice, T, TextLink, Wordmark } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { euro } from '@/lib/money';
import { callRestaurant, openPublicPage } from '@/lib/pages';
import { statusSentence } from '@/lib/status';
import { findReceipt } from '@/state/receipts';
import { c, font, gutter, radius } from '@/theme';

const STEPS: OrderStatus[] = ['new', 'preparing', 'ready', 'completed'];
const POLL_MS = 10_000;

export default function ReceiptScreen() {
  const params = useLocalSearchParams<{ number?: string }>();
  const number = Number(params.number);
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();

  // The private token was stored when the API accepted the order; the number alone reads nothing.
  const stored = useQuery({ queryKey: ['receipt-token', number], queryFn: () => findReceipt(number), enabled: Number.isFinite(number) });
  const restaurant = useMenu().data?.restaurant;
  const phone = restaurant?.phone;
  const phoneE164 = restaurant?.phone_e164;
  const token = stored.data?.token;
  const receipt = useQuery({
    queryKey: ['receipt', number],
    queryFn: () => getReceipt(token!),
    enabled: !!token,
    refetchInterval: (q) => (focused && q.state.data?.status !== 'completed' ? POLL_MS : false),
    retry: 3,
  });

  const data = receipt.data;
  const lastStatus = useRef<OrderStatus | null>(null);
  useEffect(() => {
    if (!data) return;
    if (lastStatus.current && lastStatus.current !== data.status) AccessibilityInfo.announceForAccessibility(statusSentence(data));
    lastStatus.current = data.status;
  }, [data]);

  const missing = stored.isSuccess && !token;
  const backToMenu = () => {
    // Close the receipt and land on the Menu tab, whichever tab the order started from.
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/menu');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.cream, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Wordmark />
        <T style={styles.thanks} accessibilityRole="header">
          {sq.receipt.thanks}
        </T>
        {Number.isFinite(number) ? <T style={styles.number}>{sq.receipt.number(number)}</T> : null}

        {missing || receipt.data === null ? <Notice tone="warn" text={sq.receipt.missing} /> : null}
        {!data && !missing && receipt.data !== null ? <ActivityIndicator style={{ marginTop: 24 }} accessibilityLabel={sq.receipt.loading} /> : null}

        {data ? (
          <>
            <View style={styles.status} accessible accessibilityLiveRegion="polite">
              <T style={styles.statusText}>{statusSentence(data)}</T>
              <Steps status={data.status} />
            </View>
            {receipt.isError ? <Notice tone="warn" text={sq.receipt.refreshFailed} /> : null}

            {data.estimate ? (
              <View style={styles.eta}>
                <Icon name="clock" size={20} color={c.forest} />
                <T style={{ fontFamily: font.semibold }}>
                  {`${data.fulfillment === 'pickup' ? sq.receipt.etaPickup : sq.receipt.eta} ${sq.receipt.minutes(data.estimate.min_minutes, data.estimate.max_minutes)}`}
                </T>
              </View>
            ) : null}

            <View style={styles.paper}>
              {data.destination ? (
                <View style={styles.place}>
                  <Icon name="pinStem" size={20} color={c.forest} />
                  <View style={{ flex: 1 }}>
                    <T style={styles.serifStrong}>{data.destination.address_line}</T>
                    {data.destination.address_details ? <T style={styles.serif}>{data.destination.address_details}</T> : null}
                  </View>
                </View>
              ) : data.pickup ? (
                <View style={styles.place}>
                  <Icon name="store" size={20} color={c.forest} />
                  <View style={{ flex: 1 }}>
                    <T style={styles.serifStrong}>{sq.receipt.pickupAt(data.pickup.name)}</T>
                    {data.pickup.address ? <T style={styles.serif}>{data.pickup.address}</T> : null}
                  </View>
                </View>
              ) : null}

              {data.lines.map((line) => (
                <View key={line.name} style={styles.line}>
                  <T style={styles.serif}>{`${line.quantity}× ${line.name}`}</T>
                  <T style={styles.serif}>{euro(line.line_total_cents)}</T>
                </View>
              ))}
              <View style={[styles.line, styles.rule]}>
                <T style={styles.serif}>{sq.bill.food}</T>
                <T style={styles.serif}>{euro(data.food_cents)}</T>
              </View>
              <View style={styles.line}>
                <T style={styles.serif}>{sq.bill.delivery}</T>
                <T style={styles.serif}>{euro(data.delivery_cents)}</T>
              </View>
              <View style={[styles.line, styles.rule]}>
                <T style={styles.total}>{sq.bill.total}</T>
                <T style={styles.total}>{euro(data.total_cents)}</T>
              </View>
              <View style={styles.cash}>
                <Icon name="cash" size={20} color={c.forest} />
                <T style={styles.serif}>{sq.receipt.payment}</T>
              </View>
            </View>
            {phone && phoneE164 ? (
              <TextLink label={sq.info.call(phone)} accessibilityHint={sq.info.callHint} onPress={() => callRestaurant(phoneE164)} style={styles.help} />
            ) : null}
            <TextLink label={sq.receipt.help} accessibilityHint={sq.info.opensPage} onPress={() => openPublicPage('support')} style={styles.helpNext} />
          </>
        ) : null}
      </ScrollView>
      <StickyFooter>
        <Button label={sq.receipt.backToMenu} onPress={backToMenu} />
      </StickyFooter>
    </View>
  );
}

function Steps({ status }: { status: OrderStatus }) {
  const reached = STEPS.indexOf(status);
  return (
    <View style={styles.steps}>
      {STEPS.map((step, i) => {
        const on = i <= reached;
        return (
          <View key={step} style={styles.step} accessible accessibilityLabel={`${sq.receipt.steps[step]}${on ? ', u krye' : ''}`}>
            <View style={[styles.dot, on && styles.dotOn]}>{on ? <Icon name="check" size={13} color={c.onForest} strokeWidth={2.4} /> : null}</View>
            <T style={[styles.stepLabel, on && { color: c.forest, fontFamily: font.semibold }]}>{sq.receipt.steps[step]}</T>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: 24, paddingBottom: 24 },
  help: { alignSelf: 'center', marginTop: 10 },
  helpNext: { alignSelf: 'center' },
  thanks: { fontFamily: font.serif, fontSize: 42, lineHeight: 50, textAlign: 'center', color: c.ink, marginTop: 18 },
  number: { textAlign: 'center', color: c.muted, marginTop: 4, fontFamily: font.semibold },
  status: { backgroundColor: c.sage, borderRadius: radius.card, padding: 14, marginTop: 18, gap: 12 },
  statusText: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  steps: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  step: { flex: 1, alignItems: 'center', gap: 5 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.border, backgroundColor: c.field, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: c.forest, borderColor: c.forest },
  stepLabel: { fontSize: 12, textAlign: 'center', color: c.muted },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingHorizontal: 4 },
  paper: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card, borderRadius: radius.card, padding: 16, marginTop: 16, gap: 2 },
  place: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingBottom: 12, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: c.border, borderStyle: 'dashed' },
  serif: { fontFamily: font.serifRegular, fontSize: 16, lineHeight: 22 },
  serifStrong: { fontFamily: font.serif, fontSize: 16, lineHeight: 22 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 12 },
  rule: { borderTopWidth: 1, borderTopColor: c.border, marginTop: 6, paddingTop: 10 },
  total: { fontFamily: font.serif, fontSize: 21 },
  cash: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
});
