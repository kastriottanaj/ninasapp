import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Where the app finds the Nina's API.
 * 1. EXPO_PUBLIC_API_URL (set per build profile in eas.json, or in .env for local runs).
 * 2. In development, the machine running Metro: a physical phone on the same Wi-Fi reaches
 *    the Django dev server at http://<that machine's LAN IP>:8000 automatically.
 * 3. Simulator / emulator fallbacks.
 */
export function apiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:8000`;
  const hostUri = Constants.expoConfig?.hostUri;
  if (__DEV__ && hostUri) return `http://${hostUri.split(':')[0]}:8000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
}
