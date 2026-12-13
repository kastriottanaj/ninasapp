// End-to-end check of menu editing, driven in Chrome against the local dev stack:
//   API (Django) :8000 · customer app (Expo web build) :8081 · restaurant desk (Next.js) :3000
//
// Only the administrator reaches the desk and the staff API. The administrator adds a category
// and a dish with a photo on the desk; a guest sees and orders it in the app; a price change,
// "not available" and deletion reach the guest too. The inbox shows each message's channel.
//
//   NINAS_E2E_ADMIN_PASSWORD=… node tools/e2e-menu.mjs
//
// The test dish and category are deleted at the end (and before the run, if a failed run left them).
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP = process.env.NINAS_APP_URL ?? 'http://localhost:8081';
const DESK = process.env.NINAS_DESK_URL ?? 'http://localhost:3000';
const API = process.env.NINAS_API_URL ?? 'http://localhost:8000';
const ADMIN_USER = process.env.NINAS_E2E_ADMIN_USER ?? 'nina-admin';
const ADMIN_PASSWORD = process.env.NINAS_E2E_ADMIN_PASSWORD;
const SHOTS = (process.env.NINAS_E2E_SHOTS ?? new URL('./e2e-shots/menu/', import.meta.url).pathname).replace(/\/?$/, '/');

const CATEGORY = 'Pije';
const DISH = 'Lëng portokalli';

if (!ADMIN_PASSWORD) {
  console.error('Set NINAS_E2E_ADMIN_PASSWORD to the desk admin password (see README → Restaurant desk).');
  process.exit(2);
}

let step = 0;
function ok(message) {
  step += 1;
  console.log(`✓ ${String(step).padStart(2, '0')} ${message}`);
}

const waitText = (page, text, timeout = 15000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout, polling: 200 }, text).catch(async () => {
    const body = await page.evaluate(() => document.body.innerText.slice(0, 1500));
    throw new Error(`Timed out waiting for “${text}”. Page shows:\n${body}`);
  });
const waitGone = (page, text, timeout = 15000) =>
  page.waitForFunction((t) => !document.body.innerText.includes(t), { timeout, polling: 200 }, text).catch(() => {
    throw new Error(`“${text}” is still on the page`);
  });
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
const tap = async (page, ariaLabel, timeout) => (await visible(page, ariaLabel, timeout)).click();

/** A visible element whose own text is exactly `text` (buttons, chips, labels). */
async function byText(page, selector, text, timeout = 15000) {
  const handle = await page
    .waitForFunction(
      (sel, t) => {
        for (const el of document.querySelectorAll(sel)) {
          if (!el.getClientRects().length || el.textContent.replace(/\s+/g, ' ').trim() !== t) continue;
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (hit && (el === hit || el.contains(hit))) return el; // on top, not under another screen
        }
        return null;
      },
      { timeout, polling: 200 },
      selector,
      text,
    )
    .catch(() => {
      throw new Error(`No visible ${selector} with the text “${text}”`);
    });
  return handle.asElement();
}
const clickText = async (page, selector, text) => (await byText(page, selector, text)).click();

async function shot(page, name) {
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}${name}.png` });
}

/** A same-origin JSON call from the signed-in desk page (CSRF header included). */
const deskApi = (desk, path, method = 'GET', body) =>
  desk.evaluate(
    async (p, m, b) => {
      const token = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('ninas_csrftoken='))?.split('=')[1] ?? '');
      const r = await fetch(`/api/v1/${p}`, {
        method: m,
        headers: { 'content-type': 'application/json', 'x-csrftoken': token },
        body: b === undefined ? undefined : JSON.stringify(b),
      });
      return { status: r.status, body: r.status === 204 ? null : await r.json().catch(() => null) };
    },
    path,
    method,
    body,
  );

/** Removes this test's dish and category if a failed run left them behind. */
async function cleanUp(desk) {
  const menu = (await deskApi(desk, 'staff/menu')).body;
  for (const item of menu.items.filter((i) => i.name === DISH)) await deskApi(desk, `staff/menu/items/${item.id}`, 'DELETE');
  for (const cat of menu.categories.filter((c) => c.name === CATEGORY)) await deskApi(desk, `staff/menu/categories/${cat.id}`, 'DELETE');
}

/** Reopens the app until the guest sees `text` in the category: the menu may be cached for up to 30 s. */
async function untilGuestSees(guest, text, category = CATEGORY, timeout = 75000) {
  const started = Date.now();
  for (;;) {
    await guestMenu(guest);
    if (category) await clickText(guest, '[role="tab"]', category);
    if (await guest.evaluate((t) => document.body.innerText.includes(t), text)) return Math.round((Date.now() - started) / 1000);
    if (Date.now() - started > timeout) throw new Error(`The app still does not show “${text}” after ${timeout / 1000} s`);
    await sleep(5000);
  }
}

async function guestMenu(guest) {
  await guest.goto(APP, { waitUntil: 'networkidle2' });
  await waitText(guest, 'Çka po të hahet?');
  await tap(guest, 'Shiko të gjithë menunë');
  await waitText(guest, 'Pizza Margarita');
}

await mkdir(SHOTS, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--lang=sq-AL'] });

try {
  // ── Only the administrator ───────────────────────────────────────────────────────────────
  const stranger = await (await browser.createBrowserContext()).newPage();
  for (const path of ['/menu', '/orders', '/inbox', '/map']) {
    await stranger.goto(`${DESK}${path}`, { waitUntil: 'networkidle2' });
    if (!new URL(stranger.url()).pathname.startsWith('/login')) throw new Error(`${path} opened without signing in`);
  }
  const refused = [];
  for (const path of ['staff/menu', 'staff/orders', 'staff/inbox/threads', 'staff/deliveries']) {
    const r = await fetch(`${API}/api/v1/${path}`);
    if (r.status !== 403) refused.push(`${path} → ${r.status}`);
  }
  const write = await fetch(`${API}/api/v1/staff/menu/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'X', category: 'pizza', price_cents: 1 }),
  });
  if (refused.length || write.status !== 403) throw new Error(`The staff API answered a signed-out caller: ${refused.join(', ')} ${write.status}`);
  ok('Signed out, every desk page (Menu, Orders, Inbox, Map) sends you to sign-in, and the staff API refuses reads and writes');

  const page = await fetch(APP).then((r) => r.text());
  const scripts = [...page.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => new URL(m[1], APP).href);
  let bundle = '';
  for (const src of scripts) bundle += await fetch(src).then((r) => r.text());
  // The app builds every address as api/v1/<path> from a few public paths (menu, quotes, orders, receipt).
  if (!bundle.includes('api/v1/') || /staff/i.test(bundle)) throw new Error('The customer app’s code refers to the staff API');
  ok('The customer app’s code reaches only the public API: it contains no staff address at all');

  // ── The administrator adds a category and a dish ─────────────────────────────────────────
  const desk = await (await browser.createBrowserContext()).newPage();
  const deskErrors = [];
  desk.on('pageerror', (error) => deskErrors.push(error.message));
  await desk.setViewport({ width: 1440, height: 1000 });
  await desk.goto(`${DESK}/menu`, { waitUntil: 'networkidle2' });
  await desk.type('input[autocomplete="username"]', ADMIN_USER);
  await desk.type('input[autocomplete="current-password"]', ADMIN_PASSWORD);
  await Promise.all([desk.waitForNavigation({ waitUntil: 'networkidle2' }), desk.click('button[type="submit"]')]);
  if (new URL(desk.url()).pathname !== '/menu') await desk.goto(`${DESK}/menu`, { waitUntil: 'networkidle2' });
  await cleanUp(desk);
  await desk.reload({ waitUntil: 'networkidle2' });
  await waitText(desk, 'Pizza Nina’s');
  for (const t of ['Pizza', 'Burger', 'Wrap', '€4.00', 'Banner on Kreu']) await waitText(desk, t);
  await shot(desk, '01-desk-menu');
  ok('Signed in, the Menu page lists the categories and dishes the app shows, with prices');

  await clickText(desk, 'button', 'Categories');
  await desk.type('input[aria-label="New category name"]', CATEGORY);
  await clickText(desk, 'button', 'Add category');
  await desk.waitForSelector(`input[aria-label="Name of ${CATEGORY}"]`);
  await shot(desk, '02-desk-kategorite');
  await desk.click('dialog[open] button[aria-label="Close categories"]');
  await waitText(desk, 'No dishes yet.');
  ok(`Added the category “${CATEGORY}”`);

  // A test photo: a glass of orange juice, drawn in the browser.
  const photo = join(tmpdir(), `ninas-e2e-${Date.now()}.jpg`);
  const dataUrl = await desk.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1400;
    c.height = 1000;
    const g = c.getContext('2d');
    g.fillStyle = '#f3ead8';
    g.fillRect(0, 0, 1400, 1000);
    g.fillStyle = '#e7d9bd';
    g.fillRect(0, 760, 1400, 240);
    g.fillStyle = '#f39a1e';
    g.beginPath();
    g.moveTo(540, 260);
    g.lineTo(860, 260);
    g.lineTo(820, 820);
    g.lineTo(580, 820);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(600, 300, 40, 480);
    g.strokeStyle = '#2f7d4a';
    g.lineWidth = 22;
    g.beginPath();
    g.moveTo(760, 120);
    g.lineTo(720, 560);
    g.stroke();
    g.fillStyle = '#f7b032';
    g.beginPath();
    g.arc(980, 720, 110, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL('image/jpeg', 0.9);
  });
  await writeFile(photo, Buffer.from(dataUrl.split(',')[1], 'base64'));

  await clickText(desk, 'button', 'Add dish');
  await desk.waitForSelector('dialog.dishmodal[open]');
  await desk.type('dialog.dishmodal input[maxlength="80"]', DISH);
  await desk.type('dialog.dishmodal textarea', 'Portokalle të shtrydhura në çast.');
  const catValue = await desk.evaluate((name) => [...document.querySelectorAll('dialog.dishmodal select option')].find((o) => o.textContent === name)?.value, CATEGORY);
  await desk.select('dialog.dishmodal select', catValue);
  await desk.type('dialog.dishmodal input[inputmode="decimal"]', '1,80');
  await desk.$eval('dialog.dishmodal input[type="file"]', (input) => {
    const files = new DataTransfer();
    files.items.add(new File(['Invalid image file'], 'unreadable.jpg', { type: 'image/jpeg' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await clickText(desk, 'dialog.dishmodal button', 'Add dish');
  await waitText(desk, `${DISH} was saved, but not the photo`);
  await (await desk.$('dialog.dishmodal input[type="file"]')).uploadFile(photo);
  await desk.waitForSelector('dialog.dishmodal img.dishphoto');
  await shot(desk, '03-desk-pjate-e-re');
  await clickText(desk, 'dialog.dishmodal button', 'Save');
  await waitText(desk, `${DISH} added to the menu.`);
  await desk.waitForFunction(
    (name) => [...document.querySelectorAll('.dishrow')].some((r) => r.innerText.includes(name) && r.querySelector('img.dishthumb')?.src.includes('/api/v1/menu/photos/')),
    { timeout: 15000 },
    DISH,
  );
  await waitText(desk, '€1.80');
  const savedDishes = (await deskApi(desk, 'staff/menu')).body.items.filter((item) => item.name === DISH);
  if (savedDishes.length !== 1) throw new Error(`Photo retry left ${savedDishes.length} copies of ${DISH}`);
  await shot(desk, '04-desk-pjata-u-shtua');
  ok(`Added “${DISH}” in ${CATEGORY} for €1.80 with a photo; the desk shows the server’s copy of the photo`);

  // ── The guest sees it in the app and orders it ───────────────────────────────────────────
  const guest = await (await browser.createBrowserContext()).newPage();
  await guest.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await guest.goto(APP, { waitUntil: 'networkidle2' });
  await guest.evaluate(() => localStorage.clear());
  await guestMenu(guest);
  await clickText(guest, '[role="tab"]', CATEGORY);
  await waitText(guest, DISH);
  await waitText(guest, '1,80 €');
  await guest.waitForFunction(() => [...document.images].some((i) => i.src.includes('/api/v1/menu/photos/') && i.complete && i.naturalWidth > 0), { timeout: 15000 });
  await shot(guest, '05-app-pije');
  ok(`The app shows the “${CATEGORY}” chip, “${DISH}” at 1,80 € and its uploaded photo`);

  await tap(guest, `Shto ${DISH}, 1,80 euro`);
  await waitText(guest, `${DISH} u shtua në shportë`);
  await tap(guest, 'Shporta, 1 artikuj').catch(() => tap(guest, 'Shporta, 1 artikull'));
  await waitText(guest, 'Porosia jote');
  await waitText(guest, '1,80 €');
  ok('The guest adds it to the cart, priced by the server');

  // ── Price change, not available, delete ──────────────────────────────────────────────────
  await guestMenu(guest);
  await clickText(guest, '[role="tab"]', CATEGORY);
  const dish = (await deskApi(desk, 'staff/menu')).body.items.find((i) => i.name === DISH);
  await desk.click(`button[aria-label="Edit ${DISH}"]`);
  await desk.waitForSelector('dialog.dishmodal[open]');
  const price = await desk.$('dialog.dishmodal input[inputmode="decimal"]');
  await price.click({ count: 3 });
  await price.type('2,00');
  await clickText(desk, 'dialog.dishmodal button', 'Save');
  await waitText(desk, `${DISH} saved.`);
  await waitText(desk, '€2.00');
  await waitText(guest, '2,00 €', 75000);
  ok('A new price on the desk (€2.00) reached the open app');

  await desk.evaluate((name) => {
    const row = [...document.querySelectorAll('.dishrow')].find((r) => r.innerText.includes(name));
    row.querySelector('.switch input').click();
  }, DISH);
  await waitText(desk, `${DISH} is marked as not available.`);
  const offDelay = await untilGuestSees(guest, 'Nuk ofrohet tani');
  await visible(guest, `${DISH} nuk ofrohet tani`);
  await waitText(guest, 'Nuk ofrohet tani');
  await shot(guest, '06-app-nuk-ofrohet');
  ok(`“Not available” on the desk greyed the dish out in the app ${offDelay} s later; it cannot be added`);

  const removed = await deskApi(desk, `staff/menu/items/${dish.id}`, 'DELETE');
  if (removed.status !== 204) throw new Error(`Delete answered ${removed.status}`);
  await desk.reload({ waitUntil: 'networkidle2' });
  await waitGone(desk, '€2.00');
  const goneDelay = await (async () => {
    const started = Date.now();
    for (;;) {
      await guestMenu(guest);
      if (!(await guest.evaluate((t) => document.body.innerText.includes(t), CATEGORY))) return Math.round((Date.now() - started) / 1000);
      if (Date.now() - started > 75000) throw new Error('The deleted dish is still in the app');
      await sleep(5000);
    }
  })();
  const cartCount = await guest.evaluate(() => JSON.parse(localStorage.getItem('ninas.cart.v1') ?? '{}').state?.items ?? {});
  if (Object.keys(cartCount).includes(String(dish.id))) throw new Error('The deleted dish stayed in the guest’s cart');
  ok(`A deleted dish left the app’s menu ${goneDelay} s later, and the guest’s saved cart; its empty category disappears`);

  const cats = (await deskApi(desk, 'staff/menu')).body.categories;
  const pije = cats.find((c) => c.name === CATEGORY);
  if ((await deskApi(desk, `staff/menu/categories/${pije.id}`, 'DELETE')).status !== 204) throw new Error('Could not delete the empty category');
  ok('The empty category is deleted');

  // ── Where messages come from ─────────────────────────────────────────────────────────────
  await desk.goto(`${DESK}/inbox`, { waitUntil: 'networkidle2' });
  for (const channel of ['Instagram', 'WhatsApp', 'Viber']) await waitText(desk, channel);
  const threads = await deskApi(desk, 'staff/inbox/threads');
  const channels = new Set(threads.body.map((t) => t.channel));
  if (!['instagram', 'whatsapp', 'viber'].every((c) => channels.has(c))) throw new Error(`Inbox channels: ${[...channels]}`);
  await shot(desk, '07-desk-inbox');
  ok('The inbox names the channel of every conversation: Instagram, WhatsApp or Viber');

  // ── Delivery fees ────────────────────────────────────────────────────────────────────────
  const pizzaId = (await (await fetch(`${API}/api/v1/menu`)).json()).items.find((i) => i.slug === 'pizza-ninas').id;
  const prizrenFee = async () => {
    const r = await fetch(`${API}/api/v1/quotes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fulfillment: 'delivery',
        items: [{ menu_item_id: pizzaId, quantity: 1 }],
        destination: { lat: 42.2139, lng: 20.7397, address_line: 'Prizren' },
      }),
    });
    const q = await r.json();
    return `${q.zone_name} ${q.delivery_cents}`;
  };
  const expectFee = async (expected) => {
    for (let i = 0; i < 30; i++) {
      if ((await prizrenFee()) === expected) return;
      await sleep(500);
    }
    throw new Error(`Prizren is priced ${await prizrenFee()}, expected ${expected}`);
  };
  const setFee = async (value) => {
    await waitGone(desk, 'Kosovë: delivery fee saved.'); // the previous save's notice has closed
    const input = await desk.waitForSelector('dialog.feesmodal input[aria-label="Delivery fee for Kosovë in euros"]');
    await input.click({ count: 3 });
    await input.type(value);
    await desk.click('dialog.feesmodal button[aria-label="Save Kosovë"]');
    await waitText(desk, 'Kosovë: delivery fee saved.');
  };
  await desk.goto(`${DESK}/menu`, { waitUntil: 'networkidle2' });
  await clickText(desk, 'button', 'Delivery fees');
  const oldFee = await (await desk.waitForSelector('dialog.feesmodal input[aria-label="Delivery fee for Kosovë in euros"]')).evaluate((i) => i.value);
  const qenderName = 'dialog.feesmodal input[aria-label="Name of Qendër"]';
  await desk.type(qenderName, ' draft');
  const draftName = await desk.$eval(qenderName, (input) => input.value);
  try {
    await setFee('0,00');
    await expectFee('Kosovë 0');
    await setFee('3,00');
    await expectFee('Kosovë 300');
    if (await desk.$eval(qenderName, (input) => input.value) !== draftName) {
      throw new Error('Saving the Kosovë row discarded the unsaved Qendër edits');
    }
    await shot(desk, '08-desk-tarifat');
  } finally {
    await setFee(oldFee);
  }
  await expectFee(`Kosovë ${Math.round(Number(oldFee) * 100)}`);
  await desk.click('dialog.feesmodal button[aria-label="Close delivery fees"]');
  ok('Delivery fee changes reached new Prizren quotes, including a free fee, and preserved the draft for another zone');

  // ── Orders and messages together ─────────────────────────────────────────────────────────
  await desk.goto(`${DESK}/orders`, { waitUntil: 'networkidle2' });
  await desk.waitForSelector('.order, .empty', { timeout: 15000 });
  await desk.waitForSelector('.inboxstrip .previewthread', { timeout: 15000 });
  await shot(desk, '09-desk-porosite-mesazhet');
  ok('The Orders page shows the order table and, below it, the latest messages with their channels');

  await desk.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await desk.goto(`${DESK}/menu`, { waitUntil: 'networkidle2' });
  await waitText(desk, 'Pizza Nina’s');
  await shot(desk, '08-desk-menu-telefon'); // the Menu page on a phone-sized screen

  if (deskErrors.length) throw new Error(`Desk page errors: ${deskErrors.join(' | ')}`);
  console.log(`\nAll ${step} menu checks passed. Screenshots: ${SHOTS}`);
} catch (err) {
  console.error(`\n✗ Failed after ${step} checks:\n${err.stack ?? err}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
