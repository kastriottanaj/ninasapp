import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Fulfillment } from '@/api/types';

export type Destination = {
  lat: number;
  lng: number;
  addressLine: string;
  addressDetails: string;
};

type CartState = {
  items: Record<string, number>; // menu item id → quantity (no prices: those come from the server)
  fulfillment: Fulfillment;
  destination: Destination | null;
  add: (id: number) => void;
  decrement: (id: number) => void;
  remove: (id: number) => void;
  setFulfillment: (f: Fulfillment) => void;
  setDestination: (d: Destination) => void;
  clear: () => void;
};

const MAX_QTY = 20;

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: {},
      fulfillment: 'delivery',
      destination: null,
      add: (id) => set((s) => ({ items: { ...s.items, [id]: Math.min(MAX_QTY, (s.items[id] ?? 0) + 1) } })),
      decrement: (id) =>
        set((s) => {
          const next = { ...s.items };
          if ((next[id] ?? 0) <= 1) delete next[id];
          else next[id] -= 1;
          return { items: next };
        }),
      remove: (id) =>
        set((s) => {
          const next = { ...s.items };
          delete next[id];
          return { items: next };
        }),
      setFulfillment: (fulfillment) => set({ fulfillment }),
      setDestination: (destination) => set({ destination }),
      // The delivery address is kept for the next order; only the dishes are cleared.
      clear: () => set({ items: {} }),
    }),
    { name: 'ninas.cart.v1', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

export const cartCount = (items: Record<string, number>) => Object.values(items).reduce((a, b) => a + b, 0);

export const cartLines = (items: Record<string, number>) =>
  Object.entries(items)
    .map(([id, quantity]) => ({ menu_item_id: Number(id), quantity }))
    .sort((a, b) => a.menu_item_id - b.menu_item_id);
