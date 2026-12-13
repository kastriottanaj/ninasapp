// Icon paths reused from design/restaurant-desk.html.
const paths = {
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 7h6 M9 11h6 M9 15h3',
  map: 'm3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15 M15 6v15',
  inbox: 'M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5 3v-4a3 3 0 0 1-1-2z M7 9h10 M7 13h7',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  bag: 'M5 8h14l1 13H4z M9 9V6a3 3 0 0 1 6 0v3',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M16 16l5 5',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12 M18 6 6 18',
  kitchen: 'M4 14h16 M3 18h18 M6 14a6 6 0 0 1 12 0 M12 6V4',
  store: 'M4 10v10h16V10 M3 10l2-6h14l2 6 M3 10q2 4 4 0 2 4 5 0 2 4 5 0 2 4 4 0 M9 20v-5h5v5',
  instagram: 'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17.5 6.8h.1',
  whatsapp: 'M21 11.6a9 9 0 0 1-13.8 7.7L3 20.6l1.4-4.2A9 9 0 1 1 21 11.6z M8 8c.8 4.1 3.6 6.8 7.6 7.6l1-2-2.3-1.2-1.1 1c-1.5-.7-2.6-1.8-3.3-3.3l.9-1L9.6 7z',
  viber: 'M19.5 4.7c2.3 1.8 2.3 10.6 0 12.5-1.4 1.2-4.6 1.7-8.1 1.6L7 22v-3.7c-2-.4-3.1-1-3.6-2.7-1.1-3.7-.7-9.3 1-10.9 2.5-2.1 12.4-2.1 15.1 0z M8 7.5c0 3.5 3.2 7.1 6.8 7.4l1.2-1.7-2.2-1.4-.9.8c-1.2-.6-2-1.5-2.6-2.6l.7-.8-1.3-2.1z M14 7c1.6.3 2.6 1.3 2.9 2.9',
  plug: 'm9 4 2 3 M14 2l2 3 M7 9l9-5 M8 9l2 4a4 4 0 0 0 7-4l-2-3 M12 16c-3 .5-2.5 5-7 5',
  check: 'm5 12 4 4 10-10',
  message: 'M3 4h18v13H8l-5 4z',
  external: 'M14 4h6v6 M20 4l-9 9 M10 5H4v15h15v-7',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  directions: 'm12 2 10 10-10 10L2 12z M9 13v-2a1 1 0 0 1 1-1h5 M13 8l2 2-2 2',
  menu: 'M7 3v8 M5 3v5a2 2 0 0 0 4 0V3 M7 11v10 M16 21V3c-2.2 1.3-3 4-3 7 0 2 1 3 3 3',
  plus: 'M12 5v14 M5 12h14',
  photo: 'M4 6h16v13H4z M4 16l5-5 4 4 3-3 4 4 M15.5 9.5h.1',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, className = 'ic' }: { name: IconName; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  );
}
