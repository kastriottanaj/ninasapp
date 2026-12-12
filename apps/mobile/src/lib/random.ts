import * as Crypto from 'expo-crypto';

const toBase64Url = (bytes: Uint8Array) => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = [(n >> 18) & 63, (n >> 12) & 63, (n >> 6) & 63, n & 63].map((v) => alphabet[v]);
    out += chars.slice(0, i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2).join('');
  }
  return out;
};

/** 256-bit opaque receipt token; only its hash is stored by the server. */
export const newGuestToken = () => toBase64Url(Crypto.getRandomBytes(32));
export const newIdempotencyKey = () => Crypto.randomUUID().replace(/-/g, '');
export { toBase64Url };
