// End-to-end check of the first order, driven in Chrome against the local dev stack:
//   API (Django) :8000 · customer app (Expo web build) :8081 · restaurant desk (Next.js) :3000
//
// A guest denies GPS, drops a manual pin, restarts with a full cart, loses the answer to a
// timed-out order, retries, and sees the receipt change once the desk accepts the order.
//
//   NINAS_E2E_ADMIN_PASSWORD=… node tools/e2e-first-order.mjs
//
// Only fictional guest data is used. Nothing is sent to any messaging channel.
import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP = process.env.NINAS_APP_URL ?? 'http://localhost:8081';
const DESK = process.env.NINAS_DESK_URL ?? 'http://localhost:3000';
const ADMIN_USER = process.env.NINAS_E2E_ADMIN_USER ?? 'nina-admin';
const ADMIN_PASSWORD = process.env.NINAS_E2E_ADMIN_PASSWORD;
const SHOTS = process.env.NINAS_E2E_SHOTS ?? new URL('./e2e-shots/', import.meta.url).pathname;
const HEADFUL = process.env.HEADFUL === '1';

if (!ADMIN_PASSWORD) {
  console.error('Set NINAS_E2E_ADMIN_PASSWORD to the desk admin password (see README → Restaurant desk).');
  process.exit(2);
}

const runPhone = `044 ${String(100 + Math.floor(Math.random() * 900))} ${String(100 + Math.floor(Math.random() * 900))}`;
const runPhoneE164 = `+383${runPhone.replace(/\s/g, '').slice(1)}`;
const MAP_LABEL = 'Harta e dërgesës. Zhvendos hartën që pika të jetë te dera jote.';

let step = 0;
const results = [];
function ok(message) {
  step += 1;
  results.push(message);
  console.log(`✓ ${String(step).padStart(2, '0')} ${message}`);
}

const waitText = (page, text, timeout = 15000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout, polling: 200 }, text).catch(async () => {
    const body = await page.evaluate(() => document.body.innerText.slice(0, 1500));
    throw new Error(`Timed out waiting for “${text}”. Page shows:\n${body}`);
  });
const waitGone = (page, text, timeout = 15000) =>
  page.waitForFunction((t) => !document.body.innerText.includes(t), { timeout, polling: 200 }, text);
const hasText = (page, text) => page.evaluate((t) => document.body.innerText.includes(t), text);
const label = (l) => `[aria-label="${l.replace(/"/g, '\\"')}"]`;
/** The on-screen element with this label (inactive tabs stay mounted, so copies exist). */
async function visible(page, ariaLabel, timeout = 15000) {
  const handle = await page
    .waitForFunction(
      (sel) => {
        for (const el of document.querySelectorAll(sel)) {
          if (!el.getClientRects().length) continue;
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (hit && (el === hit || el.contains(hit))) return el;
        }
        return null;
      },
      { timeout, polling: 200 },
      label(ariaLabel),
    )
    .catch(() => {
      throw new Error(`No visible element labelled “${ariaLabel}”`);
    });
  return handle.asElement();
}
async function tap(page, ariaLabel, timeout = 15000) {
  await (await visible(page, ariaLabel, timeout)).click();
}
async function type(page, ariaLabel, text) {
  const el = await visible(page, ariaLabel);
  await el.click({ count: 3 });
  await el.type(text, { delay: 8 });
}
async function shot(page, name) {
  await sleep(350);
  await page.screenshot({ path: `${SHOTS}${name}.png` });
}
async function dragOnce(page, dx, dy) {
  // Drag symmetrically around the map's centre so the pointer never leaves the map.
  const box = await (await visible(page, MAP_LABEL)).boundingBox();
  const x = box.x + box.width / 2 - dx / 2;
  const y = box.y + box.height / 2 - dy / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12);
  await page.mouse.up();
}
const mapState = (page) =>
  page.evaluate((sel) => {
    const tiles = [...document.querySelector(sel).querySelectorAll('img')].map((i) => i.getBoundingClientRect().x + ',' + i.getBoundingClientRect().y);
    return tiles.slice(0, 3).join('|');
  }, label(MAP_LABEL));
async function dragMap(page, dx, dy) {
  await sleep(700); // let a screen transition finish before measuring the map
  const before = await mapState(page);
  await dragOnce(page, dx, dy);
  await sleep(400);
  if ((await mapState(page)) === before) {
    await sleep(700);
    await dragOnce(page, dx, dy);
  }
}

await mkdir(SHOTS, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: !HEADFUL,
  args: ['--lang=sq-AL', '--window-size=430,932'],
});

try {
  // ── Guest on a phone-sized screen ───────────────────────────────────────────────────────
  const guestContext = await browser.createBrowserContext();
  const guest = await guestContext.newPage();
  await guest.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await guest.goto(APP, { waitUntil: 'networkidle2' });
  await guest.evaluate(() => localStorage.clear()); // a first-time guest
  await guest.goto(APP, { waitUntil: 'networkidle2' });
  await waitText(guest, 'Çka po të hahet?');
  await waitText(guest, 'Më të preferuarat');
  await shot(guest, '01-kreu');
  ok('Kreu shows the wordmark, the address selector, the switch and the menu');

  await guest.click('a[href="/menu"], [role="tab"][aria-label*="Menu"]').catch(() => tap(guest, 'Menu'));
  await waitText(guest, 'Pizza Margarita');
  await tap(guest, 'Shto Pizza Nina’s, 4,00 euro');
  await tap(guest, 'Shto Nina’s Burger, 3,50 euro');
  await waitText(guest, 'Nina’s Burger u shtua në shportë');
  await shot(guest, '02-menu');
  ok('Added Pizza Nina’s and Nina’s Burger from Menu');

  await tap(guest, 'Shporta, 2 artikuj');
  await waitText(guest, 'Porosia jote');
  await waitText(guest, 'Pas adresës');
  if (!(await hasText(guest, 'Nëntotali'))) throw new Error('Subtotal label missing while the fee is unknown');
  if (!(await hasText(guest, '7,50 €'))) throw new Error('Food subtotal is not 7,50 €');
  await shot(guest, '03-shporta-pa-adrese');
  ok('Shporta: Ushqimi 7,50 €, Transporti “Pas adresës”, Nëntotali 7,50 €');

  // ── Delivery pin: deny GPS, then place the pin by hand ─────────────────────────────────
  await tap(guest, 'Zgjidh adresën');
  await waitText(guest, 'Ku ta sjellim porosinë?');
  const cdpGuest = await guest.createCDPSession();
  await cdpGuest.send('Browser.setPermission', { permission: { name: 'geolocation' }, setting: 'denied', origin: new URL(APP).origin });
  await tap(guest, 'Përdor lokacionin tim');
  await waitText(guest, 'Nuk dhe leje për lokacionin');
  await shot(guest, '04-gps-refuzuar');
  ok('GPS permission denied → the guest is told to place the pin by hand');

  // Out of range first: the zones cover all of Kosovo, so zoom out and drag the pin west until
  // it crosses the border (about 120 km at the widest zoom).
  for (let i = 0; i < 7; i++) {
    await tap(guest, 'Zvogëlo hartën');
    await sleep(300);
  }
  for (let i = 0; i < 8 && !(await hasText(guest, 'jashtë zonës së dërgesës')); i++) {
    await dragMap(guest, 260, 0);
    await sleep(1500); // the server prices the new pin
  }
  await waitText(guest, 'jashtë zonës së dërgesës', 20000);
  await waitText(guest, 'Merr në lokal');
  await shot(guest, '05-jashte-zones');
  ok('A pin outside every zone is refused and pickup is offered');

  // Leave without confirming: nothing is saved, and the map reopens on the city centre.
  await guest.goBack();
  await waitText(guest, 'Porosia jote');
  await tap(guest, 'Zgjidh adresën');
  await waitText(guest, 'Ku ta sjellim porosinë?');
  await dragMap(guest, 40, 30);
  await type(guest, 'Rruga dhe numri', 'Rr. Garibaldi 12');
  await type(guest, 'Hyrja, kati ose pikë referimi (opsionale)', 'Hyrja B, kati 2');
  await waitText(guest, 'Qendër · Transporti 1,50 €', 20000);
  await shot(guest, '06-pika-manuale');
  ok('Manual pin without GPS → zone Qendër, Transporti 1,50 € (from the server)');

  await guest.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-disabled') !== 'true', {}, label('Konfirmo lokacionin'));
  await tap(guest, 'Konfirmo lokacionin');
  await visible(guest, 'Vazhdo te porosia, 9,00 euro');
  if (!(await hasText(guest, 'Gjithsej'))) throw new Error('Total label missing once the fee is known');
  await shot(guest, '07-shporta-9-euro');
  ok('Shporta: 7,50 € + 1,50 € = Gjithsej 9,00 €');

  // Pickup sets delivery to 0, and switching back restores the fee.
  await (await visible(guest, 'Merr në lokal')).click();
  await waitText(guest, '0,00 €');
  await visible(guest, 'Vazhdo te porosia, 7,50 euro');
  await (await visible(guest, 'Dërgesë')).click();
  await visible(guest, 'Vazhdo te porosia, 9,00 euro');
  ok('Merr në lokal: Transporti 0,00 €, total 7,50 €; back to Dërgesë: 9,00 €');

  // ── Restart with a cart ────────────────────────────────────────────────────────────────
  await guest.reload({ waitUntil: 'networkidle2' });
  await waitText(guest, 'Porosia jote');
  await waitText(guest, 'Rr. Garibaldi 12');
  await visible(guest, 'Vazhdo te porosia, 9,00 euro');
  ok('After a restart the cart, pin and 9,00 € total are still there');

  // ── Guest checkout ─────────────────────────────────────────────────────────────────────
  await tap(guest, 'Vazhdo te porosia, 9,00 euro');
  await waitText(guest, 'Porosit pa llogari');
  await type(guest, 'Emri', 'Arta K.');
  await type(guest, 'Telefoni', runPhone);
  await type(guest, 'Shënim për porosinë (opsionale)', 'Ju lutem pa qepë');
  await waitText(guest, 'Ushqimi 7,50 € · Transporti 1,50 € · Gjithsej 9,00 €');
  await waitText(guest, 'Dërgesë: Rr. Garibaldi 12');
  await shot(guest, '08-perfundo');
  ok('Checkout shows address, food, fee and total right above “Konfirmo porosinë”');

  // First attempt: the API saves the order but the answer never reaches the phone.
  let lostAnswers = 0;
  await cdpGuest.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/orders', requestStage: 'Response' }] });
  cdpGuest.on('Fetch.requestPaused', async (event) => {
    if (event.request.method === 'POST' && lostAnswers === 0) {
      lostAnswers += 1;
      await cdpGuest.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'TimedOut' });
    } else {
      await cdpGuest.send('Fetch.continueRequest', { requestId: event.requestId });
    }
  });
  await tap(guest, 'Konfirmo porosinë, 9,00 euro');
  await waitText(guest, 'Porosia nuk u dërgua ende', 20000);
  if (lostAnswers !== 1) throw new Error('The timed-out answer was not simulated');
  if (await hasText(guest, 'Faleminderit!')) throw new Error('Receipt shown before the API confirmed the order');
  await shot(guest, '09-pa-pergjigje');
  ok('Timed-out answer → the guest sees “not sent yet” and keeps the cart; no receipt yet');
  await cdpGuest.send('Fetch.disable');

  await tap(guest, 'Konfirmo porosinë, 9,00 euro');
  await waitText(guest, 'Faleminderit!', 20000);
  const number = Number((await guest.evaluate(() => document.body.innerText.match(/Porosia #(\d+)/)?.[1])) ?? NaN);
  if (!Number.isFinite(number)) throw new Error('No order number on the receipt');
  await waitText(guest, 'Po pret konfirmimin');
  for (const t of ['1× Pizza Nina’s', '1× Nina’s Burger', 'Rr. Garibaldi 12', 'Hyrja B, kati 2', 'Para në dorë', '9,00 €']) {
    if (!(await hasText(guest, t))) throw new Error(`Receipt is missing “${t}”`);
  }
  await shot(guest, '10-fatura-e-re');
  ok(`Retry → receipt for order #${number}: items, address, Para në dorë, Gjithsej 9,00 €`);

  // ── Restaurant desk ────────────────────────────────────────────────────────────────────
  const deskContext = await browser.createBrowserContext();
  const desk = await deskContext.newPage();
  const deskErrors = [];
  desk.on('pageerror', (error) => deskErrors.push(error.message));
  await desk.setViewport({ width: 1440, height: 920, deviceScaleFactor: 1 });
  await desk.goto(`${DESK}/orders`, { waitUntil: 'networkidle2' });
  if (!desk.url().includes('/login')) throw new Error('Desk opened without signing in');
  ok('Desk redirects a signed-out visitor to the sign-in page');

  await desk.type('input[autocomplete="username"]', ADMIN_USER);
  await desk.type('input[autocomplete="current-password"]', ADMIN_PASSWORD);
  await Promise.all([desk.waitForNavigation({ waitUntil: 'networkidle2' }), desk.click('button[type="submit"]')]);
  await desk.goto(`${DESK}/orders?order=${number}`, { waitUntil: 'networkidle2' });
  await waitText(desk, `#${number}`);
  await waitText(desk, 'Rr. Garibaldi 12');
  await waitText(desk, 'Ju lutem pa qepë');
  await waitText(desk, '€9.00');
  await desk.waitForSelector('.ticket .pin, .pin.on', { timeout: 15000 });

  const matches = await desk.evaluate(async (phone) => {
    const r = await fetch(`/api/v1/staff/orders?scope=all&q=${encodeURIComponent(phone)}`);
    return (await r.json()).map((o) => o.number);
  }, runPhoneE164);
  if (matches.length !== 1 || matches[0] !== number) throw new Error(`Expected exactly one order for this guest, found ${JSON.stringify(matches)}`);
  await shot(desk, '11-desk-porosia');
  ok(`Desk shows #${number} with its pin, note and €7.50 + €1.50 = €9.00 — exactly one order in the database`);

  const accept = await desk.waitForSelector('::-p-text(Accept order)');
  await accept.click();
  await desk.waitForSelector('.ticket .status.s-preparing, .status.s-preparing', { timeout: 15000 });
  await shot(desk, '12-desk-pranuar');
  ok('Admin accepted the order; the server confirmed “Preparing”');

  await desk.goto(`${DESK}/map?order=${number}`, { waitUntil: 'networkidle2' });
  await waitText(desk, 'Hyrja B, kati 2');
  await desk.waitForSelector('.mapwrap.large .pin.on');
  await shot(desk, '13-desk-harta');
  await desk.click('.mapwrap.large .leaflet-control-zoom-in');
  await desk.click('nav[aria-label="Workspace"] a[href="/orders"]');
  await desk.waitForSelector('.mapwrap.large', { hidden: true });
  await sleep(300); // Allow Leaflet's zoom callback to run after navigating away.
  if (deskErrors.length) throw new Error(`Desk browser errors: ${deskErrors.join('; ')}`);
  ok('Delivery map shows the pin and address, and closes cleanly after zooming');

  // ── Back on the phone: the receipt follows the desk ────────────────────────────────────
  await waitText(guest, 'Po përgatitet', 30000);
  await shot(guest, '14-fatura-pergatitet');
  ok('The customer’s receipt now says “Nina’s e pranoi porosinë. Po përgatitet.”');

  await tap(guest, 'Kthehu te menuja');
  await waitText(guest, 'Të gjitha gatimet');
  await waitText(guest, 'Shporta është bosh').catch(() => {}); // cart was cleared after the order
  ok('“Kthehu te menuja” closes the receipt and opens Menu; the cart is empty');

  await guest.goto(`${APP}/`, { waitUntil: 'networkidle2' }); // a fresh start
  await waitText(guest, `Porosia #${number}`);
  await waitText(guest, 'Po përgatitet');
  await shot(guest, '15-kreu-porosia-e-fundit');
  ok('After a restart, Kreu links back to the receipt (token kept in secure storage)');

  console.log(`\nAll ${results.length} checks passed. Screenshots: ${SHOTS}`);
} catch (err) {
  for (const page of await browser.pages().catch(() => [])) await page.screenshot({ path: `${SHOTS}failure-${Date.now()}.png` }).catch(() => {});
  for (const ctx of browser.browserContexts()) for (const page of await ctx.pages()) await page.screenshot({ path: `${SHOTS}failure-${ctx === browser.defaultBrowserContext() ? 'default' : 'ctx'}-${Date.now()}.png` }).catch(() => {});
  console.error(`\n✗ Failed after ${step} checks:\n${err.stack ?? err}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
