// Light client-side check so guests get instant feedback; the API is authoritative.
// Accepts Kosovo local numbers (044 123 456), +383 / 00383 and other international numbers.
export function looksLikePhone(raw: string): boolean {
  const text = raw.trim();
  if (!/^[+0-9][0-9 ()\-./]*$/.test(text)) return false;
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+') || text.startsWith('00')) {
    const international = text.startsWith('00') ? digits.slice(2) : digits;
    return international.length >= 8 && international.length <= 15;
  }
  // Local Kosovo format: 0 + 8 digits (mobile 04x xxx xxx, landline 038 xxx xxx).
  return digits.startsWith('0') && digits.length === 9;
}
