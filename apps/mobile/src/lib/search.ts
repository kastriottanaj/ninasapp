// Diacritic-insensitive search for Albanian dish names: "kerpudha" finds "kërpudha",
// "cka" finds "Çka", and "ninas" or "nina's" finds "Nina’s" (apostrophes are ignored).
const FOLD: Record<string, string> = { ç: 'c', Ç: 'c', ë: 'e', Ë: 'e', '’': '', '‘': '', 'ʼ': '', "'": '', '`': '' };

export function fold(text: string): string {
  let out = '';
  for (const ch of text) out += FOLD[ch] ?? ch;
  const base = typeof out.normalize === 'function' ? out.normalize('NFD').replace(/[̀-ͯ]/g, '') : out;
  return base.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function matches(query: string, ...fields: string[]): boolean {
  const q = fold(query);
  if (!q) return true;
  return fields.some((f) => fold(f).includes(q));
}
