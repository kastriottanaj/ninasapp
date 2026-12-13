import { focusManager, keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { AppState, Platform } from 'react-native';

import { useCart, cartLines } from '@/state/cart';

import { createQuote, getMenu } from './client';
import type { MenuItem, QuoteRequest } from './types';

/** Pause polling while the app is in the background (React Query's focus = app is active). */
export function useAppStateFocus() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
    return () => sub.remove();
  }, []);
}

export function useMenu({ refetchInterval }: { refetchInterval?: number } = {}) {
  return useQuery({ queryKey: ['menu'], queryFn: getMenu, staleTime: 30_000, refetchInterval });
}

/**
 * A dish the restaurant deleted on the desk leaves the guest's saved cart as soon as the new menu
 * arrives, so the cart never holds a line the guest cannot see or remove.
 */
export function useDropRemovedDishes() {
  // The tabs layout observes the shared menu while the app is open.
  const { data } = useMenu({ refetchInterval: 30_000 });
  const items = useCart((s) => s.items);
  const remove = useCart((s) => s.remove);
  useEffect(() => {
    if (!data) return;
    const known = new Set(data.items.map((i) => i.id));
    for (const id of Object.keys(items)) if (!known.has(Number(id))) remove(Number(id));
  }, [data, items, remove]);
}

export function useMenuIndex(): Map<number, MenuItem> {
  const { data } = useMenu();
  return useMemo(() => new Map((data?.items ?? []).map((i) => [i.id, i])), [data]);
}

/** Current cart + fulfilment + destination as a quote request (prices never leave the server). */
export function useQuoteRequest(): QuoteRequest | null {
  const items = useCart((s) => s.items);
  const fulfillment = useCart((s) => s.fulfillment);
  const destination = useCart((s) => s.destination);
  return useMemo(() => {
    const lines = cartLines(items);
    if (lines.length === 0) return null;
    return {
      fulfillment,
      items: lines,
      ...(fulfillment === 'delivery' && destination
        ? {
            destination: {
              lat: destination.lat,
              lng: destination.lng,
              address_line: destination.addressLine,
              address_details: destination.addressDetails,
            },
          }
        : {}),
    };
  }, [items, fulfillment, destination]);
}

/** Re-quotes whenever the cart, address, pin or fulfilment changes. */
export function useQuote(request: QuoteRequest | null, enabled = true) {
  const focused = useIsFocused();
  return useQuery({
    queryKey: ['quote', request],
    queryFn: () => createQuote(request!),
    enabled: enabled && request !== null,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: focused && request?.fulfillment === 'delivery' && request.destination ? 30_000 : false,
    retry: 1,
  });
}
