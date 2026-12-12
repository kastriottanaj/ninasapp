/** Formats integer euro cents the way Kosovo customers read them: 3,50 € · 1.250,00 €. */
export function euro(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fraction = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '−' : ''}${whole},${fraction} €`;
}

/** Screen-reader friendly amount, e.g. "3,50 euro". */
export function euroSpoken(cents: number): string {
  return euro(cents).replace(' €', ' euro');
}
