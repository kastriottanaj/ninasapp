import { newGuestToken, newIdempotencyKey, toBase64Url } from '@/lib/random';

describe('tokens', () => {
  it('encodes base64url without padding', () => {
    expect(toBase64Url(new Uint8Array([0xfb, 0xff]))).toBe('-_8');
    expect(toBase64Url(new Uint8Array([1, 2, 3]))).toBe('AQID');
  });

  it('makes 256-bit receipt tokens the API accepts', () => {
    const token = newGuestToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newGuestToken()).not.toBe(token);
  });

  it('makes idempotency keys the API accepts', () => {
    expect(newIdempotencyKey()).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });
});
