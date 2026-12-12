import { useFocusEffect, router } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMenu, useMenuIndex, useQuote, useQuoteRequest } from '@/api/queries';
import { FOOD_IMAGES } from '@/components/food';
import { Icon } from '@/components/Icon';
import { AddressSelector, Bill, FulfillmentSwitch, Stepper, s as shop } from '@/components/Shop';
import { StickyFooter } from '@/components/StickyFooter';
import { Button, Heading, Notice, T } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { euro } from '@/lib/money';
import { problemMessages } from '@/lib/problems';
import { cartCount, useCart } from '@/state/cart';
import { getPending } from '@/state/receipts';
import { c, font, gutter } from '@/theme';

export default function CartScreen() {
  const items = useCart((s) => s.items);
  const fulfillment = useCart((s) => s.fulfillment);
  const destination = useCart((s) => s.destination);
  const { add, decrement, setFulfillment } = useCart.getState();
  const { data: menu } = useMenu();
  const index = useMenuIndex();
  const request = useQuoteRequest();
  const quote = useQuote(request);
  const [pending, setPending] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getPending().then((p) => setPending(p !== null));
    }, []),
  );

  if (cartCount(items) === 0) {
    return (
      <View style={styles.empty}>
        <Icon name="bag" size={48} />
        <Heading style={{ textAlign: 'center' }}>{sq.cart.empty}</Heading>
        <T style={{ textAlign: 'center', marginBottom: 22 }}>{sq.cart.emptyHint}</T>
        <Button label={sq.cart.seeMenu} onPress={() => router.navigate('/menu')} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  const q = quote.data;
  const fresh = q && !quote.isPlaceholderData;
  const localFood = Object.entries(items).reduce((sum, [id, n]) => sum + (index.get(Number(id))?.price_cents ?? 0) * n, 0);
  const food = q?.food_cents ?? localFood;
  const deliveryKnown = fulfillment === 'pickup' ? 0 : q?.delivery_cents ?? null;
  const delivery = quote.isFetching && !fresh ? 'pending' : deliveryKnown;
  const messages = q ? problemMessages(q.problems.filter((p) => p.code !== 'destination_required'), index) : [];
  const needsAddress = fulfillment === 'delivery' && !destination;
  const canContinue = !!q && q.eligible && !quote.isFetching;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        {pending ? (
          <Notice tone="warn" text={sq.cart.pendingTitle}>
            <T>{sq.cart.pendingBody}</T>
          </Notice>
        ) : null}
        <Heading level={3} style={{ marginTop: 6 }}>
          {sq.cart.yourOrder}
        </Heading>
        {Object.entries(items).map(([id, quantity]) => {
          const dish = index.get(Number(id));
          if (!dish) return null;
          return (
            <View key={id} style={[shop.row, !dish.is_available && shop.dimmed]}>
              <Image source={FOOD_IMAGES[dish.image_key]} style={styles.thumb} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <T style={shop.dishName}>{dish.name}</T>
                <T style={shop.price}>{euro(dish.price_cents)}</T>
                {!dish.is_available ? <T style={shop.unavailable}>{sq.menu.unavailable}</T> : null}
              </View>
              <Stepper name={dish.name} quantity={quantity} onIncrease={() => add(dish.id)} onDecrease={() => decrement(dish.id)} />
            </View>
          );
        })}
        <FulfillmentSwitch value={fulfillment} onChange={setFulfillment} />
        <AddressSelector
          fulfillment={fulfillment}
          destination={destination}
          pickup={menu?.restaurant.pickup}
          subtitle={fulfillment === 'delivery' && destination ? q?.zone_name || destination.addressDetails || undefined : undefined}
          onPress={fulfillment === 'delivery' ? () => router.push('/address') : undefined}
        />
        {messages.map((m) => (
          <Notice key={m} tone="warn" text={m} />
        ))}
        {quote.isError ? <Notice tone="warn" text={sq.problems.network} /> : null}
        <Bill food={food} delivery={delivery} showTotal={deliveryKnown !== null} />
      </ScrollView>
      <StickyFooter inTabs>
        {needsAddress ? (
          <Button label={sq.cart.chooseAddress} onPress={() => router.push('/address')} />
        ) : (
          <Button
            label={sq.cart.continue}
            amount={q && deliveryKnown !== null ? euro(q.total_cents) : undefined}
            disabled={!canContinue}
            loading={quote.isFetching && !q}
            onPress={() => router.push('/checkout')}
          />
        )}
      </StickyFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingBottom: 24 },
  empty: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 6 },
  thumb: { width: 64, height: 64, borderRadius: 9 },
  label: { fontFamily: font.bold, color: c.ink },
});
