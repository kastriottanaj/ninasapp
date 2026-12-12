import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { c, gutter } from '@/theme';

/** The main action, pinned within thumb reach above the home indicator / navigation bar. */
export function StickyFooter({ children, inTabs = false }: { children: React.ReactNode; inTabs?: boolean }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { paddingBottom: inTabs ? 10 : Math.max(insets.bottom, 12) }]}>{children}</View>;
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.cream, paddingHorizontal: gutter, paddingTop: 10, gap: 8 },
});
