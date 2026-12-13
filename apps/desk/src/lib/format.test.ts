import { describe, expect, it } from 'vitest';

import { ACTION_LABEL, coords, directionsUrl, euroInput, money, parseEuro, phone } from './format';

describe('desk formatting', () => {
  it('shows euro amounts the way the reference desk does', () => {
    expect(money(900)).toBe('€9.00');
    expect(money(750)).toBe('€7.50');
    expect(money(150)).toBe('€1.50');
  });

  it('groups phone numbers for reading aloud on a call', () => {
    expect(phone('+38344123456')).toBe('+383 44 123 456');
    expect(phone('+4915123456789')).toBe('+4915123456789');
  });

  it('links directions to the confirmed pin, never to the device location', () => {
    expect(directionsUrl(42.6583, 21.1581)).toBe('https://www.google.com/maps/dir/?api=1&destination=42.6583%2C21.1581');
    expect(coords(42.6583, 21.1581)).toBe('42.65830, 21.15810');
  });

  it('labels the next step like the reference', () => {
    expect(ACTION_LABEL.preparing).toBe('Accept order');
    expect(ACTION_LABEL.ready).toBe('Mark as ready');
    expect(ACTION_LABEL.completed).toBe('Complete order');
  });
});

describe('price field', () => {
  it('reads euro amounts the way staff type them', () => {
    expect(parseEuro('4')).toBe(400);
    expect(parseEuro('4.5')).toBe(450);
    expect(parseEuro('4,50')).toBe(450);
    expect(parseEuro(' 12,99 € ')).toBe(1299);
    expect(parseEuro('0')).toBeNull();
    expect(parseEuro(euroInput(0), { allowZero: true })).toBe(0);
    expect(parseEuro('0,00 €', { allowZero: true })).toBe(0);
    expect(parseEuro('4.505')).toBeNull();
    expect(parseEuro('abc')).toBeNull();
    expect(parseEuro('')).toBeNull();
    expect(euroInput(450)).toBe('4.50');
  });
});
