import type { OrderStatus } from './types';

// Staff UI is English, matching the reference desk: €9.00.
const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
export const money = (cents: number) => euro.format(cents / 100);

// Kosovo uses Central European Time (IANA zone Europe/Belgrade).
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Belgrade' });
export const time = (iso: string) => clock.format(new Date(iso));

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Belgrade' });
const dayKey = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Belgrade' });
const sameDay = (a: Date, b: Date) => dayKey.format(a) === dayKey.format(b);

/** Conversation lists: 12:43 today, 11 Dec before that. */
export function when(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  return sameDay(d, now) ? clock.format(d) : day.format(d);
}

/** Message bubbles and evidence: 12:43 today, 11 Dec, 12:43 before that. */
export function stamp(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  return sameDay(d, now) ? clock.format(d) : `${day.format(d)}, ${clock.format(d)}`;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'New',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Completed',
};

export const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  preparing: 'Accept order',
  ready: 'Mark as ready',
  completed: 'Complete order',
};

export const coords = (lat: number, lng: number) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
export const directionsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
export const mapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;

/** +38344123456 → +383 44 123 456. Other countries stay in exact E.164 form. */
export function phone(e164: string): string {
  const kosovo = e164.match(/^\+383(\d{2})(\d{3})(\d{3})$/);
  return kosovo ? `+383 ${kosovo[1]} ${kosovo[2]} ${kosovo[3]}` : e164;
}

/** The price field: "4", "4.5", "4,50" or "4,50 €" → 450 cents. Anything else → null. */
export function parseEuro(text: string, { allowZero = false } = {}): number | null {
  const clean = text.replace(/€/g, '').replace(/\s/g, '').replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents > 0 || allowZero ? cents : null;
}

/** 450 → "4.50", for the price field. */
export const euroInput = (cents: number) => (cents / 100).toFixed(2);
