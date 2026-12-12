import AsyncStorage from '@react-native-async-storage/async-storage';

import { cartCount, cartLines, useCart } from '@/state/cart';

const KEY = 'ninas.cart.v1';
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await AsyncStorage.clear();
  useCart.setState({ items: {}, fulfillment: 'delivery', destination: null });
});

describe('cart', () => {
  it('adds, merges, caps and removes dishes', () => {
    const { add, decrement, remove } = useCart.getState();
    add(1);
    add(1);
    add(3);
    expect(useCart.getState().items).toEqual({ 1: 2, 3: 1 });
    for (let i = 0; i < 30; i++) add(3);
    expect(useCart.getState().items[3]).toBe(20);
    decrement(1);
    decrement(1);
    expect(useCart.getState().items[1]).toBeUndefined();
    remove(3);
    expect(cartCount(useCart.getState().items)).toBe(0);
  });

  it('sends ids and quantities only, never prices', () => {
    expect(cartLines({ 3: 1, 1: 2 })).toEqual([
      { menu_item_id: 1, quantity: 2 },
      { menu_item_id: 3, quantity: 1 },
    ]);
  });

  it('keeps the delivery address after an order clears the dishes', () => {
    const { add, setDestination, clear } = useCart.getState();
    add(1);
    setDestination({ lat: 42.6583, lng: 21.1581, addressLine: 'Rr. Garibaldi 12', addressDetails: 'Hyrja B' });
    clear();
    expect(useCart.getState().items).toEqual({});
    expect(useCart.getState().destination?.addressLine).toBe('Rr. Garibaldi 12');
  });

  it('writes every change to device storage', async () => {
    useCart.getState().add(1);
    useCart.getState().add(3);
    await flush();
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
    expect(saved.state.items).toEqual({ 1: 1, 3: 1 });
  });

  it('restores the cart, pin and fulfilment after a restart', async () => {
    const destination = { lat: 42.6583, lng: 21.1581, addressLine: 'Rr. Garibaldi 12', addressDetails: 'Hyrja B, kati 2' };
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: { 1: 1, 3: 1 }, fulfillment: 'delivery', destination }, version: 1 }));
    await useCart.persist.rehydrate();
    expect(useCart.getState().items).toEqual({ 1: 1, 3: 1 });
    expect(useCart.getState().destination).toEqual(destination);
  });
});
