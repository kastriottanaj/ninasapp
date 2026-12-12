import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import type { MenuItem } from '@/api/types';
import { sq } from '@/i18n/sq';
import { useCart } from '@/state/cart';

import { useToast } from './Toast';

export function useAddToCart() {
  const add = useCart((s) => s.add);
  const toast = useToast();
  return (item: MenuItem) => {
    if (!item.is_available) return;
    add(item.id);
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
    toast(sq.added(item.name));
  };
}
