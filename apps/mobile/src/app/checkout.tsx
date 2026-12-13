import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ApiError, NetworkError, type PlaceOrderResult } from '@/api/client';
import { useMenu, useMenuIndex, useQuote, useQuoteRequest } from '@/api/queries';
import type { Quote } from '@/api/types';
import { Icon } from '@/components/Icon';
import { AddressSelector, Bill } from '@/components/Shop';
import { StickyFooter } from '@/components/StickyFooter';
import { Button, Field, Heading, Notice, T, TextLink } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { euro } from '@/lib/money';
import { openPublicPage } from '@/lib/pages';
import { looksLikePhone } from '@/lib/phone';
import { problemMessages } from '@/lib/problems';
import { useCart } from '@/state/cart';
import { getPending } from '@/state/receipts';
import { resolvePending, submitOrder } from '@/state/submit';
import { c, font, gutter, radius } from '@/theme';

type Errors = { name?: string; phone?: string };

export default function CheckoutScreen() {
  const queryClient = useQueryClient();
  const fulfillment = useCart((s) => s.fulfillment);
  const destination = useCart((s) => s.destination);
  const clearCart = useCart((s) => s.clear);
  const { data: menu } = useMenu();
  const index = useMenuIndex();
  const quoteRequest = useQuoteRequest();
  const requestKey = JSON.stringify(quoteRequest);
  const quote = useQuote(quoteRequest);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [revisedState, setRevised] = useState<{ requestKey: string; quote: Quote; previousTotal: number } | null>(null);
  const [unsent, setUnsent] = useState(false);

  const placed = (result: PlaceOrderResult) => {
    if (result.kind !== 'placed') return;
    clearCart();
    queryClient.removeQueries({ queryKey: ['quote'] });
    queryClient.invalidateQueries({ queryKey: ['latest-receipt'] });
    router.replace({ pathname: '/receipt', params: { number: String(result.receipt.number) } });
  };

  // A submission whose answer never arrived is checked first: if it reached Nina's, show its receipt.
  useEffect(() => {
    let cancelled = false;
    getPending().then(async (p) => {
      if (!p || cancelled) return;
      setName(p.name);
      setPhone(p.phone);
      setNote(p.note);
      setUnsent(true);
      try {
        const result = await resolvePending();
        if (result && !cancelled) placed(result);
      } catch {
        // still offline: the guest can retry with the button
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep an explicit price confirmation when polling refreshes the same cart or address.
  const revised = revisedState?.requestKey === requestKey ? revisedState : null;
  const shown = revised?.quote ?? quote.data;
  const validate = () => {
    const next: Errors = {};
    if (name.trim().length < 2) next.name = sq.checkout.nameError;
    if (!looksLikePhone(phone)) next.phone = sq.checkout.phoneError;
    setErrors(next);
    return !next.name && !next.phone;
  };

  const confirm = async (accepted?: Quote) => {
    if (submitting || !validate()) return;
    const target = accepted ?? quote.data;
    if (!target || !target.eligible) return;
    setSubmitting(true);
    setFailure(null);
    try {
      const result = await submitOrder(target, { name: name.trim(), phone: phone.trim(), note: note.trim() });
      setUnsent(false);
      if (result.kind === 'placed') {
        placed(result);
      } else if (result.kind === 'revised') {
        setRevised({ requestKey, quote: result.quote, previousTotal: result.previousTotal });
      } else if (result.kind === 'not_eligible') {
        setRevised(null);
        setFailure([sq.checkout.notEligible, ...problemMessages(result.quote?.problems ?? [], index)].join(' '));
      } else {
        setFailure(sq.checkout.keyConflict);
      }
    } catch (err) {
      if (err instanceof NetworkError) {
        setUnsent(true);
        setFailure(sq.checkout.networkError);
      } else if (err instanceof ApiError && err.status === 400) {
        const customer = (err.body.customer ?? {}) as Record<string, unknown>;
        setErrors({ name: customer.name ? sq.checkout.nameError : undefined, phone: customer.phone ? sq.checkout.phoneError : undefined });
      } else {
        setFailure(sq.checkout.networkError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isDelivery = fulfillment === 'delivery';
  const ready = !!shown && shown.eligible && (!quote.isFetching || !!revised);
  const placeLabel = isDelivery ? destination?.addressLine ?? '' : `${sq.checkout.pickupAt} · ${menu?.restaurant.pickup.name ?? 'Nina’s'}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.guest}>
          <Icon name="guest" size={22} color={c.forest} />
          <T style={{ fontFamily: font.semibold }}>{sq.checkout.guest}</T>
        </View>
        {unsent ? <Notice tone="warn" text={sq.cart.pendingTitle} /> : null}
        <Heading level={3}>{sq.checkout.contact}</Heading>
        <Field
          label={sq.checkout.name}
          value={name}
          onChangeText={setName}
          placeholder={sq.checkout.namePlaceholder}
          autoComplete="name"
          textContentType="name"
          error={errors.name}
          returnKeyType="next"
        />
        <Field
          label={sq.checkout.phone}
          value={phone}
          onChangeText={setPhone}
          placeholder={sq.checkout.phonePlaceholder}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          error={errors.phone}
        />
        <View style={{ marginVertical: 8 }}>
          <AddressSelector
            fulfillment={fulfillment}
            destination={destination}
            pickup={menu?.restaurant.pickup}
            subtitle={isDelivery ? sq.checkout.deliveryTo : undefined}
            onPress={isDelivery ? () => router.push('/address') : undefined}
          />
        </View>
        <Field label={sq.checkout.note} value={note} onChangeText={setNote} placeholder={sq.checkout.notePlaceholder} maxLength={300} multiline />
        <View style={styles.pay}>
          <T style={{ fontFamily: font.bold }}>{sq.checkout.cash}</T>
          <T style={{ fontSize: 13, color: c.muted }}>{isDelivery ? sq.checkout.cashDelivery : sq.checkout.cashPickup}</T>
        </View>
        {shown ? <Bill food={shown.food_cents} delivery={shown.delivery_cents ?? null} showTotal={shown.delivery_cents != null} /> : null}
        {revised ? (
          <Notice tone="warn" text={sq.checkout.revisedTitle}>
            <T>{sq.checkout.revisedBody(euro(revised.previousTotal), euro(revised.quote.total_cents))}</T>
            {problemMessages(revised.quote.problems, index).map((m) => (
              <T key={m}>{m}</T>
            ))}
          </Notice>
        ) : null}
        {quote.data && !quote.data.eligible && !revised
          ? problemMessages(quote.data.problems, index).map((m) => <Notice key={m} tone="warn" text={m} />)
          : null}
        {failure ? <Notice tone="warn" text={failure} /> : null}
        <View style={styles.privacy}>
          <T style={styles.privacyText}>{sq.checkout.privacyNote}</T>
          <TextLink label={sq.info.privacy} accessibilityHint={sq.info.opensPage} onPress={() => openPublicPage('privacy')} />
        </View>
      </ScrollView>
      <StickyFooter>
        {shown ? (
          <View accessible style={styles.summary}>
            <T style={styles.summaryPlace} numberOfLines={2}>
              {isDelivery ? `${sq.fulfillment.delivery}: ${placeLabel}` : placeLabel}
            </T>
            <T style={styles.summaryLine}>
              {`${sq.bill.food} ${euro(shown.food_cents)} · ${sq.bill.delivery} ${shown.delivery_cents != null ? euro(shown.delivery_cents) : sq.bill.afterAddress} · ${sq.bill.total} ${euro(shown.total_cents)}`}
            </T>
          </View>
        ) : null}
        {revised ? (
          <Button label={sq.checkout.acceptRevised} amount={euro(revised.quote.total_cents)} loading={submitting} disabled={!revised.quote.eligible} onPress={() => confirm(revised.quote)} />
        ) : (
          <Button
            label={submitting ? sq.checkout.sending : sq.checkout.confirm}
            amount={shown ? euro(shown.total_cents) : undefined}
            loading={submitting}
            disabled={!ready}
            onPress={() => confirm()}
          />
        )}
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: 6, paddingBottom: 24 },
  guest: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.sage, borderRadius: radius.control, padding: 13 },
  pay: { backgroundColor: c.sage, borderRadius: radius.control, padding: 13, marginTop: 10, gap: 3 },
  privacy: { marginTop: 14 },
  privacyText: { fontSize: 13, color: c.muted },
  summary: { gap: 2 },
  summaryPlace: { fontFamily: font.semibold, fontSize: 14 },
  summaryLine: { fontSize: 13, color: c.muted },
});
