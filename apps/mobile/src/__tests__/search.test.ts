import { fold, matches } from '@/lib/search';

describe('menu search', () => {
  it('ignores Albanian diacritics, case and apostrophes', () => {
    expect(fold('Çka po të hahet?')).toBe('cka po te hahet?');
    expect(matches('ninas', 'Nina’s Burger')).toBe(true);
    expect(matches("nina's", 'Pizza Nina’s')).toBe(true);
    expect(matches('PEPERONI', 'Pizza Peperoni')).toBe(true);
    expect(matches('kerpudha', 'Pizza me kërpudha')).toBe(true);
  });

  it('does not match unrelated dishes', () => {
    expect(matches('burger', 'Pizza Margarita')).toBe(false);
  });

  it('treats an empty query as a match', () => {
    expect(matches('  ', 'Twister')).toBe(true);
  });
});
