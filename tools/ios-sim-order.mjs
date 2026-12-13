// Native check of the first order on the iOS simulator.
//
// The development build (“Nina’s Dev”) runs on a booted simulator. This script drives it through
// Metro’s debugger connection: it finds buttons and fields by their accessibility labels in the
// running React tree and calls the same handlers a tap reaches. The rest is the real native app:
//   * the iOS location permission and a simulated GPS fix;
//   * native networking to the API;
//   * receipt tokens in the Keychain;
//   * screenshots of the native screens.
// The restaurant side accepts the order through the desk’s staff API, as the desk does.
//
// Needs the API on :8000, the desk on :3000, Metro on :8081 (`npx expo start`), and the
// development build installed on a booted simulator (`npx expo run:ios`).
//
//   NINAS_E2E_ADMIN_PASSWORD=… node tools/ios-sim-order.mjs [--udid <id>] [--store-shots <dir>]
//
// --store-shots writes App Store screenshots: a clean status bar, no name or phone number on
// screen. Development only (release builds have no debugger connection). Only fictional guest
// data is used. A passing run prints no coordinates, names or phone numbers. A failure prints
// the text on screen, which is fictional too.
import { execFileSync } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: { udid: { type: 'string' }, 'store-shots': { type: 'string' }, shots: { type: 'string' } },
});
const METRO = process.env.NINAS_METRO_URL ?? 'http://localhost:8081';
const DESK = process.env.NINAS_DESK_URL ?? 'http://localhost:3000';
const ADMIN_USER = process.env.NINAS_E2E_ADMIN_USER ?? 'nina-admin';
const ADMIN_PASSWORD = process.env.NINAS_E2E_ADMIN_PASSWORD;
const APP_ID = 'com.ninas.customer.dev';
const SHOTS = (args.shots ?? new URL('./e2e-shots/ios/', import.meta.url).pathname).replace(/\/?$/, '/');
const STORE = args['store-shots'];
// A fictional delivery point in the Qendër demo zone, used as the simulated GPS fix.
const GPS = { lat: 42.6583, lng: 21.1581 };

if (!ADMIN_PASSWORD) {
  console.error('Set NINAS_E2E_ADMIN_PASSWORD to the desk admin password (see README → Restaurant desk).');
  process.exit(2);
}

const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const devices = Object.entries(JSON.parse(simctl('list', 'devices', '--json')).devices).flatMap(([runtime, list]) =>
  list.map((d) => ({ ...d, ios: runtime.match(/iOS-(\d+)-(\d+)/)?.slice(1).join('.') })),
);
const device = args.udid ? devices.find((d) => d.udid === args.udid) : devices.find((d) => d.state === 'Booted');
if (!device || device.state !== 'Booted') {
  console.error('Boot a simulator with the development build installed first (npx expo run:ios), or pass --udid.');
  process.exit(2);
}

let step = 0;
function ok(message) {
  step += 1;
  console.log(`✓ ${String(step).padStart(2, '0')} ${message}`);
}

// ── Debugger connection ────────────────────────────────────────────────────────────────────
async function appTarget() {
  const list = await (await fetch(`${METRO}/json/list`)).json();
  return list.filter((t) => t.appId === APP_ID && t.deviceName === device.name).at(-1);
}

async function connect() {
  const target = await appTarget();
  if (!target) throw new Error(`The app on ${device.name} is not connected to Metro at ${METRO}`);
  // Metro accepts debugger connections only from its own origin.
  const ws = new WebSocket(target.webSocketDebuggerUrl, { headers: { Origin: METRO } });
  const pending = new Map();
  let id = 0;
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('Metro refused the debugger connection'));
  });
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, (msg) => {
        const r = msg.result;
        if (r?.exceptionDetails) reject(new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
        else resolve(r?.result?.value);
      });
      ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
      setTimeout(() => pending.has(i) && (pending.delete(i), reject(new Error('The app did not answer'))), 5000);
    });
  return { evaluate, close: () => ws.close() };
}

// Installed in the app’s JS runtime. Inactive tabs stay mounted, so a match must not sit under a
// hidden ancestor, and the last match in tree order is the screen on top.
const DRIVER = String.raw`globalThis.__ninasDrive = (() => {
  const hook = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  const flat = (s) => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? s : {});
  const props = (f) => (f.memoizedProps && typeof f.memoizedProps === 'object' ? f.memoizedProps : null);
  // Inactive screens are detached (activityState 0) or hidden. Visual-only overlays such as the
  // add-to-cart notice are hidden from VoiceOver but on screen, so they count as text.
  function hidden(f, visualOnly = false) {
    for (let p = f; p; p = p.return) {
      const q = props(p);
      if (!q) continue;
      if (q.activityState === 0 || flat(q.style).display === 'none' || (p.tag === 22 && q.mode === 'hidden')) return true;
      if (visualOnly) continue;
      if (q.accessibilityElementsHidden === true || q['aria-hidden'] === true || q.importantForAccessibility === 'no-hide-descendants') return true;
    }
    return false;
  }
  function all(test, visualOnly) {
    const out = [];
    for (const id of hook.renderers.keys())
      for (const root of hook.getFiberRoots(id)) {
        const stack = [root.current];
        while (stack.length) {
          const f = stack.pop();
          if (test(f)) out.push(f);
          if (f.sibling) stack.push(f.sibling);
          if (f.child) stack.push(f.child);
        }
      }
    return out.filter((f) => !hidden(f, visualOnly));
  }
  const find = (label, handler) =>
    all((f) => { const q = props(f); return !!q && q.accessibilityLabel === label && typeof q[handler] === 'function'; }).at(-1);
  const event = { nativeEvent: {}, persist() {}, preventDefault() {}, stopPropagation() {} };
  return {
    state(label) {
      const f = find(label, 'onPress');
      if (!f) return 'missing';
      const q = props(f);
      return q.disabled || q.accessibilityState?.disabled || q['aria-disabled'] ? 'disabled' : 'ready';
    },
    press(label) {
      const s = this.state(label);
      if (s === 'ready') props(find(label, 'onPress')).onPress(event);
      return s;
    },
    type(label, text) {
      const f = find(label, 'onChangeText');
      if (!f) return 'missing';
      props(f).onChangeText(text);
      return 'ready';
    },
    text() {
      const parts = all((f) => f.tag === 6 && typeof f.memoizedProps === 'string', true).map((f) => f.memoizedProps);
      return parts.join('\n') + '\n' + parts.join('');
    },
    module(path) {
      for (const [id, m] of globalThis.__r.getModules()) if (m.verboseName === path) return globalThis.__r(id);
      throw new Error('No module ' + path);
    },
    scrollToEnd() {
      for (const f of all((x) => x.tag === 1 && typeof x.stateNode?.scrollToEnd === 'function')) f.stateNode.scrollToEnd({ animated: false });
      return 'ok';
    },
  };
})(); 'ready'`;

let app;
/** Connects to a JS runtime that this script has not prepared yet (a fresh start). */
async function attach() {
  const end = Date.now() + 60000;
  for (;;) {
    try {
      app = await connect();
      if ((await app.evaluate('typeof globalThis.__ninasDrive')) === 'undefined') break;
    } catch {
      // not connected yet, or the old runtime is still listed
    }
    app?.close();
    if (Date.now() > end) throw new Error(`The app on ${device.name} never connected to Metro at ${METRO}`);
    await sleep(500);
  }
  await app.evaluate(DRIVER);
  // Development warnings would cover the screens. The bundle may still be loading.
  await waitFor(async () => {
    await app.evaluate(`__ninasDrive.module('node_modules/react-native/Libraries/LogBox/LogBox.js').default.ignoreAllLogs(true)`);
    return true;
  }, 'the app bundle', 60000);
}

const js = (value) => JSON.stringify(value);
async function waitFor(check, what, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    try {
      if (await check()) return;
    } catch (err) {
      if (Date.now() > end) throw err;
    }
    if (Date.now() > end) {
      const screen = (await app.evaluate('__ninasDrive.text()').catch(() => '')).split('\n').slice(0, 40).join(' | ');
      throw new Error(`Timed out waiting for ${what}. On screen: ${screen}`);
    }
    await sleep(250);
  }
}
const hasText = async (t) => (await app.evaluate('__ninasDrive.text()')).includes(t);
const waitText = (t, timeout) => waitFor(() => hasText(t), `“${t}”`, timeout);
async function press(label, timeout) {
  await waitFor(async () => (await app.evaluate(`__ninasDrive.state(${js(label)})`)) === 'ready', `an enabled “${label}”`, timeout);
  await app.evaluate(`__ninasDrive.press(${js(label)})`);
  await sleep(450); // screen transition
}
async function type(label, text) {
  await waitFor(async () => (await app.evaluate(`__ninasDrive.type(${js(label)}, ${js(text)})`)) === 'ready', `the field “${label}”`);
}

async function shot(name, store) {
  await sleep(900); // images and transitions settle
  const png = `${SHOTS}${name}.png`;
  simctl('io', device.udid, 'screenshot', '--type=png', png);
  if (STORE && store) {
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', png, '--out', `${STORE}/${store}.jpg`], { stdio: 'ignore' });
  }
}

async function launchFresh() {
  try {
    simctl('terminate', device.udid, APP_ID);
  } catch {
    // not running
  }
  for (let i = 0; i < 20 && (await appTarget().catch(() => undefined)); i++) await sleep(250);
  // A freshly started Metro is slow to answer its first manifest request, and the launcher
  // gives up after 10 s. Ask once first.
  await fetch(METRO, { headers: { 'expo-platform': 'ios', accept: 'application/expo+json,application/json' } }).catch(() => {});
  // The development launcher opens this Metro server directly (--initialUrl). A link would
  // raise iOS’s “Open in …?” alert instead. The -EXDevMenu… arguments override the launcher’s
  // preferences for this launch only, so its menu, onboarding and floating button stay off the
  // screens.
  simctl('launch', device.udid, APP_ID,
    '-EXDevMenuShowsAtLaunch', 'NO', '-EXDevMenuIsOnboardingFinished', 'YES', '-EXDevMenuShowFloatingActionButton', 'NO',
    '--initialUrl', METRO);
  await attach();
}

// ── Desk: the staff API behind the restaurant desk ──────────────────────────────────────────
async function deskSession() {
  const jar = new Map();
  const call = async (path, init = {}) => {
    const headers = { ...init.headers, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), origin: DESK };
    const csrf = [...jar].find(([k]) => k.includes('csrftoken'))?.[1];
    if (init.method === 'POST') Object.assign(headers, { 'content-type': 'application/json', 'x-csrftoken': csrf ?? '' });
    const res = await fetch(`${DESK}${path}`, { ...init, headers, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  };
  await call('/api/v1/staff/csrf');
  const login = await call('/api/v1/staff/login', { method: 'POST', body: JSON.stringify({ username: ADMIN_USER, password: ADMIN_PASSWORD }) });
  if (login.status !== 200) throw new Error(`Desk sign-in failed (HTTP ${login.status})`);
  return call;
}

const metres = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371000;
};

// ── Run ───────────────────────────────────────────────────────────────────────────────────────
await rm(SHOTS, { recursive: true, force: true });
await mkdir(SHOTS, { recursive: true });
if (STORE) {
  await mkdir(STORE, { recursive: true });
  simctl('status_bar', device.udid, 'override', '--time', '9:41', '--dataNetwork', 'wifi', '--wifiMode', 'active', '--wifiBars', '3',
    '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'charged', '--batteryLevel', '100');
}
const runPhone = `044 ${String(100 + Math.floor(Math.random() * 900))} ${String(100 + Math.floor(Math.random() * 900))}`;
const runPhoneE164 = `+383${runPhone.replace(/\s/g, '').slice(1)}`;

try {
  console.log(`Simulator: ${device.name}, iOS ${device.ios ?? '?'}`);

  // A first-time guest: forget this app’s cart and receipts, then start it again.
  simctl('privacy', device.udid, 'grant', 'location', APP_ID);
  simctl('location', device.udid, 'set', `${GPS.lat},${GPS.lng}`);
  await launchFresh();
  await app.evaluate(`(async () => {
    const { secure } = __ninasDrive.module('src/state/secure.ts');
    await secure.remove('ninas.receipts.v1');
    await secure.remove('ninas.pending-order.v1');
    await __ninasDrive.module('src/state/cart.ts').useCart.persist.clearStorage(); // items, address and pin
  })(), 'ok'`);
  await sleep(800);
  await launchFresh();

  await waitText('Çka po të hahet?', 30000);
  await waitText('Më të preferuarat');
  await waitText('4,00 €');
  await shot('01-kreu', '01-kreu');
  ok('Kreu loads the menu from the API in the native app');

  await press('Shiko të gjithë menunë');
  await waitText('Pizza Margarita');
  await press('Shto Pizza Nina’s, 4,00 euro');
  await press('Shto Nina’s Burger, 3,50 euro');
  await waitText('Nina’s Burger u shtua në shportë');
  await shot('02-menu');
  if (STORE) {
    // The store copy waits for the notice to close, so it covers no dish.
    await waitFor(async () => !(await hasText('u shtua në shportë')), 'the notice to close', 6000);
    await shot('02b-menu', '02-menu');
  }
  ok('Added Pizza Nina’s and Nina’s Burger from Menu');

  await press('Shporta, 2 artikuj');
  await waitText('Porosia jote');
  await waitText('Pas adresës');
  await waitText('7,50 €');
  ok('Shporta: Ushqimi 7,50 €, Transporti “Pas adresës”');

  await press('Zgjidh adresën');
  await waitText('Ku ta sjellim porosinë?');
  await press('Përdor lokacionin tim');
  await waitText('Qendër · Transporti 1,50 €', 25000);
  await type('Rruga dhe numri', 'Rr. Garibaldi 12');
  await type('Hyrja, kati ose pikë referimi (opsionale)', 'Hyrja B, kati 2');
  await sleep(4000); // map tiles arrive over the network
  await shot('03-pika', '03-pika');
  ok('Location allowed → the pin moves to the GPS fix: zone Qendër, Transporti 1,50 € (from the server)');

  await press('Konfirmo lokacionin', 20000);
  await waitText('Gjithsej');
  await waitFor(async () => (await app.evaluate(`__ninasDrive.state(${js('Vazhdo te porosia, 9,00 euro')})`)) === 'ready', '“Vazhdo te porosia, 9,00 euro”');
  await shot('04-shporta-9-euro', '04-shporta');
  ok('Shporta: 7,50 € + 1,50 € = Gjithsej 9,00 €');

  await press('Vazhdo te porosia, 9,00 euro');
  await waitText('Porosit pa llogari');
  await type('Emri', 'Arta K.');
  await type('Telefoni', runPhone);
  await type('Shënim për porosinë (opsionale)', 'Ju lutem pa qepë');
  await waitText('Ushqimi 7,50 € · Transporti 1,50 € · Gjithsej 9,00 €');
  await shot('05-perfundo');
  ok('Checkout without an account: food, fee and total above “Konfirmo porosinë”');

  await press('Konfirmo porosinë, 9,00 euro');
  await waitText('Faleminderit!', 20000);
  await waitText('Po pret konfirmimin');
  const number = Number((await app.evaluate('__ninasDrive.text()')).match(/Porosia #(\d+)/)?.[1] ?? NaN);
  if (!Number.isFinite(number)) throw new Error('No order number on the receipt');
  for (const t of ['1× Pizza Nina’s', '1× Nina’s Burger', 'Rr. Garibaldi 12', 'Para në dorë', '9,00 €']) {
    if (!(await hasText(t))) throw new Error(`Receipt is missing “${t}”`);
  }
  await shot('06-fatura-e-re');
  ok(`Receipt for order #${number}: items, address, cash on delivery, 9,00 €`);

  // ── Restaurant ────────────────────────────────────────────────────────────────────────────
  const desk = await deskSession();
  const matches = await (await desk(`/api/v1/staff/orders?scope=all&q=${encodeURIComponent(runPhoneE164)}`)).json();
  if (matches.length !== 1 || matches[0].number !== number) throw new Error(`Expected one order for this guest, found ${matches.length}`);
  const order = await (await desk(`/api/v1/staff/orders/${number}`)).json();
  const off = metres({ lat: order.lat, lng: order.lng }, GPS);
  if (!(off < 30)) throw new Error('The desk pin is not where the guest confirmed it');
  if (order.food_cents !== 750 || order.delivery_cents !== 150 || order.total_cents !== 900) {
    throw new Error('The desk does not show 7,50 € + 1,50 € = 9,00 €');
  }
  ok(`The desk sees #${number} once, total 9,00 € with 1,50 € delivery, pin within ${Math.round(off)} m of the guest’s fix`);

  const accepted = await desk(`/api/v1/staff/orders/${number}/transition`, {
    method: 'POST',
    body: JSON.stringify({ to_status: 'preparing', expected_version: order.version }),
  });
  if (accepted.status !== 200 || (await accepted.json()).status !== 'preparing') throw new Error(`Accept failed (HTTP ${accepted.status})`);
  await desk('/api/v1/staff/logout', { method: 'POST' });
  ok('The admin accepted the order; the server confirmed “Preparing”');

  await waitText('Po përgatitet', 30000);
  await shot('07-fatura-pergatitet', '05-fatura');
  ok('The receipt in the iOS app now says the order is being prepared');

  await launchFresh();
  await waitText(`Porosia #${number}`, 30000);
  await waitText('Po përgatitet');
  await shot('08-kreu-porosia', '06-kreu-porosia');
  ok('After a restart, Kreu links back to the receipt (token kept in the Keychain)');

  // ── Privacy policy and support page: both stores require the policy inside the app ─────────
  // Record what the in-app browser is asked to open, and let it open for real.
  await app.evaluate(`(() => {
    const browser = __ninasDrive.module('node_modules/expo-web-browser/build/WebBrowser.js');
    globalThis.__ninasOpened = [];
    if (!browser.__ninasRecorded) {
      const open = browser.openBrowserAsync;
      browser.openBrowserAsync = (url, options) => { globalThis.__ninasOpened.push(url); return open(url, options); };
      browser.__ninasRecorded = true;
    }
    __ninasDrive.scrollToEnd();
  })(), 'ok'`);
  await sleep(600);
  await shot('09-kreu-fundi');
  const apiBase = await app.evaluate(`__ninasDrive.module('src/api/config.ts').apiBaseUrl()`);
  for (const [label, page, title, name] of [
    ['Politika e privatësisë', 'privacy', 'Politika e privatësisë – Nina’s', '10-privatesia'],
    ['Ndihmë dhe kontakt', 'support', 'Ndihmë dhe kontakt – Nina’s', '11-ndihme'],
  ]) {
    await press(label);
    await waitFor(async () => (await app.evaluate('globalThis.__ninasOpened.length')) > 0, `the in-app browser for “${label}”`);
    const opened = await app.evaluate('globalThis.__ninasOpened.pop()');
    if (opened !== `${apiBase}/${page}/`) throw new Error(`“${label}” opened ${opened}, expected ${apiBase}/${page}/`);
    const served = await fetch(opened);
    const html = await served.text();
    if (served.status !== 200 || !html.includes(`<title>${title}</title>`)) throw new Error(`${opened} answered HTTP ${served.status} without “${title}”`);
    await sleep(5000); // Safari’s view controller starts and loads the page
    await shot(name);
    await app.evaluate(`__ninasDrive.module('node_modules/expo-web-browser/build/WebBrowser.js').dismissBrowser()`);
    await sleep(1200);
  }
  ok(`Kreu links to the privacy policy and the support page; each opens ${apiBase}/… in the in-app browser`);

  console.log(`\nAll ${step} checks passed on ${device.name}. Screenshots: ${SHOTS}${STORE ? ` and ${STORE}` : ''}`);
} catch (err) {
  await shot(`failure-${Date.now()}`).catch(() => {});
  console.error(`\n✗ Failed after ${step} checks:\n${err.stack ?? err}`);
  process.exitCode = 1;
} finally {
  app?.close();
  if (STORE) simctl('status_bar', device.udid, 'clear');
}
