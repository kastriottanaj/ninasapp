import { euro, euroSpoken } from '@/lib/money';

describe('euro', () => {
  it.each([
    [0, '0,00 €'],
    [150, '1,50 €'],
    [350, '3,50 €'],
    [750, '7,50 €'],
    [900, '9,00 €'],
    [1000, '10,00 €'],
    [125000, '1.250,00 €'],
  ])('formats %i cents as %s', (cents, text) => {
    expect(euro(cents)).toBe(text);
  });

  it('reads well for screen readers', () => {
    expect(euroSpoken(900)).toBe('9,00 euro');
  });
});
