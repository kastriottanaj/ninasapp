import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useMenu } from '@/api/queries';
import { InfoFooter } from '@/components/InfoFooter';
import { LatestOrder } from '@/components/LatestOrder';
import { AddressSelector, CategoryChips, DishRow, DishTile, FulfillmentSwitch, HeroCard, SearchField } from '@/components/Shop';
import { Button, Heading, Notice, T } from '@/components/ui';
import { useAddToCart } from '@/components/useAddToCart';
import { sq } from '@/i18n/sq';
import { matches } from '@/lib/search';
import { useCart } from '@/state/cart';
import { gutter } from '@/theme';

export default function HomeScreen() {
  const { data, isLoading, isError, refetch } = useMenu();
  const fulfillment = useCart((s) => s.fulfillment);
  const destination = useCart((s) => s.destination);
  const setFulfillment = useCart((s) => s.setFulfillment);
  const addToCart = useAddToCart();
  const [query, setQuery] = useState('');

  const items = useMemo(() => data?.items ?? [], [data]);
  const featured = items.find((i) => i.is_featured);
  const popular = items.filter((i) => i.is_popular);
  const results = query.trim() ? items.filter((i) => matches(query, i.name)) : null;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <LatestOrder />
      <AddressSelector
        fulfillment={fulfillment}
        destination={destination}
        pickup={data?.restaurant.pickup}
        subtitle={fulfillment === 'delivery' ? (destination ? destination.addressDetails || sq.fulfillment.delivery : sq.cart.seeDeliveryFee) : undefined}
        onPress={fulfillment === 'delivery' ? () => router.push('/address') : undefined}
      />
      <FulfillmentSwitch value={fulfillment} onChange={setFulfillment} />
      <Heading>{sq.home.question}</Heading>
      <SearchField value={query} onChangeText={setQuery} />

      {isLoading ? <ActivityIndicator style={{ marginTop: 24 }} accessibilityLabel={sq.menu.loading} /> : null}
      {isError ? (
        <Notice tone="warn" text={sq.menu.error}>
          <Button variant="secondary" label={sq.menu.retry} onPress={() => refetch()} />
        </Notice>
      ) : null}

      {results ? (
        <View style={{ marginTop: 10 }}>
          {results.length === 0 ? <T style={styles.hint}>{sq.search.noResults(query.trim())}</T> : null}
          {results.map((item) => (
            <DishRow key={item.id} item={item} onAdd={addToCart} />
          ))}
        </View>
      ) : (
        <>
          {featured ? <HeroCard item={featured} onAdd={addToCart} /> : null}
          <CategoryChips categories={data?.categories ?? []} value={null} onChange={(category) => router.navigate({ pathname: '/menu', params: { category } })} />
          {popular.length ? <Heading level={3}>{sq.home.favourites}</Heading> : null}
          <View style={styles.grid}>
            {popular.map((item) => (
              <View key={item.id} style={styles.cell}>
                <DishTile item={item} onAdd={addToCart} />
              </View>
            ))}
          </View>
          <Button variant="secondary" label={sq.home.seeMenu} onPress={() => router.navigate('/menu')} style={{ marginTop: 13 }} />
        </>
      )}
      <InfoFooter />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  cell: { width: '48.6%', flexGrow: 1 },
  hint: { marginVertical: 12, color: '#51614F' },
});
