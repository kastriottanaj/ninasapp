import { looksLikePhone } from '@/lib/phone';

describe('looksLikePhone', () => {
  it.each(['044 123 456', '049123456', '+383 44 123 456', '00383 44 123 456', '+49 151 23456789', '038 123 456'])('accepts %s', (n) => {
    expect(looksLikePhone(n)).toBe(true);
  });

  it.each(['', '12', '044 12', 'telefoni', '+1 2', '44 123 456 789 012'])('rejects %s', (n) => {
    expect(looksLikePhone(n)).toBe(false);
  });
});
