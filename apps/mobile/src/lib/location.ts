import * as Location from 'expo-location';

import type { LatLng } from './geo';

export type LocateResult =
  | { kind: 'ok'; position: LatLng; approximate: boolean }
  | { kind: 'denied' | 'servicesOff' | 'unavailable' };

const withTimeout = <T,>(promise: Promise<T>, ms: number) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

/**
 * One foreground fix, requested only after the guest taps “Përdor lokacionin tim”.
 * The app never asks for background location and never stores a location history.
 */
export async function locateOnce(): Promise<LocateResult> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return { kind: 'servicesOff' };
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return { kind: 'denied' };
    const fix = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 12000);
    const reduced = permission.ios?.accuracy === 'reduced' || (permission.android?.accuracy as string | undefined) === 'coarse';
    return {
      kind: 'ok',
      position: { lat: fix.coords.latitude, lng: fix.coords.longitude },
      approximate: reduced || (fix.coords.accuracy ?? 0) > 100,
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Street + number for a pin, or null when the platform geocoder has nothing (or fails). */
export async function streetFor({ lat, lng }: LatLng): Promise<string | null> {
  try {
    const [place] = await withTimeout(Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }), 8000);
    if (!place) return null;
    const street = place.street ?? place.name ?? '';
    const number = place.streetNumber ? ` ${place.streetNumber}` : '';
    return street ? `${street}${number}`.trim() : null;
  } catch {
    return null;
  }
}

export async function pointFor(address: string, cityHint: string): Promise<LatLng | null> {
  try {
    const [hit] = await withTimeout(Location.geocodeAsync(`${address}, ${cityHint}`), 8000);
    return hit ? { lat: hit.latitude, lng: hit.longitude } : null;
  } catch {
    return null;
  }
}
