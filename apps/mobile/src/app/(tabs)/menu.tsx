import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { useMenu } from '@/api/queries';
import { CategoryChips, DishRow, SearchField, type CategoryFilter } from '@/components/Shop';
import { Button, Heading, Notice, T } from '@/components/ui';
import { useAddToCart } from '@/components/useAddToCart';
import { sq } from '@/i18n/sq';
import { matches } from '@/lib/search';
import { gutter } from '@/theme';

export default function MenuScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const { data, isLoading, isError, refetch } = useMenu();
  const categories = useMemo(() => data?.categories ?? [], [data]);
  const current = categories.find((cat) => cat.slug === params.category);
  const category: CategoryFilter = current ? current.slug : 'all';
  const addToCart = useAddToCart();
  const [query, setQuery] = useState('');

  const items = useMemo(
    () => (data?.items ?? []).filter((i) => (category === 'all' || i.category === category) && matches(query, i.name)),
    [data, category, query],
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => String(i.id)}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View>
          <SearchField value={query} onChangeText={setQuery} />
          <View style={{ height: 10 }} />
          <CategoryChips categories={categories} value={category} onChange={(next) => router.setParams({ category: next })} />
          <Heading level={3}>{current ? current.name : sq.menu.allDishes}</Heading>
          {isLoading ? <ActivityIndicator accessibilityLabel={sq.menu.loading} /> : null}
          {isError ? (
            <Notice tone="warn" text={sq.menu.error}>
              <Button variant="secondary" label={sq.menu.retry} onPress={() => refetch()} />
            </Notice>
          ) : null}
          {!isLoading && !isError && items.length === 0 ? <T style={{ color: '#51614F' }}>{sq.search.noResults(query.trim())}</T> : null}
        </View>
      }
      renderItem={({ item }) => <DishRow item={item} onAdd={addToCart} />}
    />
  );
}

const styles = StyleSheet.create({ content: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 28 } });
