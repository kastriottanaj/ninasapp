import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getReceipt } from '@/api/client';
import { sq } from '@/i18n/sq';
import { statusSentence } from '@/lib/status';
import { listReceipts } from '@/state/receipts';
import { c, font, radius } from '@/theme';

import { Icon } from './Icon';
import { T } from './ui';

const HIDE_COMPLETED_AFTER_MS = 2 * 60 * 60 * 1000;

/** Lets a guest reopen their latest receipt after closing or restarting the app. */
export function LatestOrder() {
  const focused = useIsFocused();
  const latest = useQuery({ queryKey: ['latest-receipt'], queryFn: async () => (await listReceipts())[0] ?? null });
  const { refetch } = latest;
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );
  const entry = latest.data;
  const receipt = useQuery({
    queryKey: ['latest-receipt-status', entry?.number],
    queryFn: async () => {
      const found = await getReceipt(entry!.token);
      // A finished order stops being advertised on Kreu a while after it was completed.
      const stale = !!found && found.status === 'completed' && Date.now() - Date.parse(found.status_changed_at) > HIDE_COMPLETED_AFTER_MS;
      return found && !stale ? found : null;
    },
    enabled: !!entry,
    refetchInterval: (q) => (focused && q.state.data?.status !== 'completed' ? 20_000 : false),
  });
  const r = receipt.data;
  if (!r) return null;

  const sentence = statusSentence(r);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sq.home.latestOrder(r.number)}. ${sentence} ${sq.home.openReceipt}`}
      onPress={() => router.push({ pathname: '/receipt', params: { number: String(r.number) } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <Icon name="clock" size={22} color={c.onForest} />
      <View style={{ flex: 1 }}>
        <T style={styles.title}>{sq.home.latestOrder(r.number)}</T>
        <T style={styles.body}>{sentence}</T>
      </View>
      <Icon name="chevron" size={20} color={c.onForest} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: c.forest, borderRadius: radius.control, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 10 },
  title: { color: c.onForest, fontFamily: font.bold, fontSize: 15 },
  body: { color: c.onForest, fontSize: 13, lineHeight: 18 },
});
