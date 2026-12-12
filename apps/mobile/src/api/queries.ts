import { focusManager, keepPreviousData, useQuery } from '@tanstack/react-query';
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

export function useMenu() {
  return useQuery({ queryKey: ['menu'], queryFn: getMenu, staleTime: 60_000 });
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
  return useQuery({
    queryKey: ['quote', request],
    queryFn: () => createQuote(request!),
    enabled: enabled && request !== null,
    placeholderData: keepPreviousData,
    staleTime: 4 * 60_000,
    retry: 1,
  });
}
