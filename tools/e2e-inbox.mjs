// End-to-end check of the unified inbox, driven in Chrome against the local dev stack:
//   API (Django) :8000 · restaurant desk (Next.js) :3000
//
// Resets the five development sample conversations (fictional people, demo account ids), then
// reads, filters, searches, links and labels them in the desk. The reply box is demo-only: the
// check proves that saving a reply creates no message on the server. Nothing is sent anywhere.
//
//   NINAS_E2E_ADMIN_PASSWORD=… node tools/e2e-inbox.mjs
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DESK = process.env.NINAS_DESK_URL ?? 'http://localhost:3000';
const API = process.env.NINAS_API_URL ?? 'http://127.0.0.1:8000';
const ADMIN_USER = process.env.NINAS_E2E_ADMIN_USER ?? 'nina-admin';
const ADMIN_PASSWORD = process.env.NINAS_E2E_ADMIN_PASSWORD;
const SHOTS = process.env.NINAS_E2E_SHOTS ?? new URL('./e2e-shots/', import.meta.url).pathname;
const HEADFUL = process.env.HEADFUL === '1';
const API_DIR = new URL('../services/api/', import.meta.url).pathname;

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
const rows = (page) => page.$$eval('nav[aria-label="Conversations"] .thread strong', (els) => els.map((e) => e.firstChild.textContent.trim()));
async function waitRows(page, expected, timeout = 15000) {
  const want = JSON.stringify(expected);
  await page
    .waitForFunction(
      (w) => JSON.stringify([...document.querySelectorAll('nav[aria-label="Conversations"] .thread strong')].map((e) => e.firstChild.textContent.trim())) === w,
      { timeout, polling: 200 },
      want,
    )
    .catch(async () => {
      throw new Error(`Expected conversations ${want}, saw ${JSON.stringify(await rows(page))}`);
    });
}
const navCount = (page) => page.$eval('a[href="/inbox"].navbtn', (a) => a.querySelector('.navcount')?.textContent ?? '0');
async function shot(page, name) {
  await sleep(350);
  await page.screenshot({ path: `${SHOTS}${name}.png` });
}
const staff = (page, path, init) =>
  page.evaluate(
    async (p, i) => {
      const r = await fetch(`/api/v1/${p}`, i);
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    path,
    init ?? {},
  );

await mkdir(SHOTS, { recursive: true });
execFileSync(`${API_DIR}.venv/bin/python`, ['manage.py', 'load_inbox_fixtures', '--reset'], { cwd: API_DIR, stdio: 'ignore' });
ok('Development sample conversations reset (fictional guests, demo account ids)');

const browser = await puppeteer.launch({ executablePath: CHROME, headless: !HEADFUL, args: ['--lang=en-GB'] });
const context = await browser.createBrowserContext();
const desk = await context.newPage();
await desk.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1 });
try {
  // ── Signed-out visitors and unsigned webhooks get nothing ─────────────────────────────────
  const unsigned = await fetch(`${API}/webhooks/instagram`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"object":"instagram","entry":[]}' });
  if (unsigned.status !== 403) throw new Error(`Unsigned webhook answered ${unsigned.status}`);
  const signedOut = await fetch(`${API}/api/v1/staff/inbox/threads`);
  if (signedOut.status !== 403) throw new Error(`Signed-out inbox answered ${signedOut.status}`);
  ok('Unsigned webhook refused (403) and the inbox API refuses signed-out visitors (403)');

  await desk.goto(`${DESK}/inbox`, { waitUntil: 'networkidle2' });
  if (!desk.url().includes('/login')) throw new Error('Inbox opened without signing in');
  await desk.type('input[autocomplete="username"]', ADMIN_USER);
  await desk.type('input[autocomplete="current-password"]', ADMIN_PASSWORD);
  await Promise.all([desk.waitForNavigation({ waitUntil: 'networkidle2' }), desk.click('button[type="submit"]')]);

  // ── Orders page: unread count and recent messages ─────────────────────────────────────────
  await desk.goto(`${DESK}/orders`, { waitUntil: 'networkidle2' });
  await desk.waitForFunction(() => document.querySelector('a[href="/inbox"].navbtn .navcount')?.textContent === '3', { timeout: 15000 });
  await waitText(desk, 'A mund ta sillni porosinë te hyrja B?');
  ok('Nav shows 3 unread conversations; Recent messages lists the newest guest messages');

  // ── One time-ordered list across channels ─────────────────────────────────────────────────
  await desk.goto(`${DESK}/inbox`, { waitUntil: 'networkidle2' });
  await waitRows(desk, ['Arta K.', 'Elira M.', 'Luan H.', 'Dion B.', 'Besa R.']);
  await waitText(desk, 'Select a conversation to read its messages.');
  await shot(desk, '16-desk-inbox');
  ok('Inbox lists Instagram, WhatsApp and Viber conversations newest first; nothing is opened (or marked read) by itself');

  await desk.select('select[aria-label="Channel"]', 'whatsapp');
  await waitRows(desk, ['Elira M.', 'Besa R.']);
  await desk.select('select[aria-label="Channel"]', '');
  await desk.type('input[aria-label="Search messages"]', 'pikante');
  await waitRows(desk, ['Luan H.']);
  await desk.click('input[aria-label="Search messages"]', { count: 3 });
  await desk.keyboard.press('Backspace');
  await waitRows(desk, ['Arta K.', 'Elira M.', 'Luan H.', 'Dion B.', 'Besa R.']);
  ok('Channel filter (WhatsApp → 2) and search (“pikante” → Luan H.) work');

  // ── Thread view and read state ────────────────────────────────────────────────────────────
  await (await desk.waitForSelector('nav[aria-label="Conversations"] .thread ::-p-text(Arta K.)')).click();
  await desk.waitForSelector('.chatlog .bubble.out');
  const bubbles = await desk.$$eval('.chatlog .bubble', (els) => els.map((e) => [e.classList.contains('out') ? 'out' : 'in', e.firstChild.textContent]));
  if (JSON.stringify(bubbles) !== JSON.stringify([['out', 'Përshëndetje Arta! Si mund t’ju ndihmojmë?'], ['in', 'A mund ta sillni porosinë te hyrja B?']])) {
    throw new Error(`Unexpected thread: ${JSON.stringify(bubbles)}`);
  }
  await desk.waitForFunction(() => document.querySelector('a[href="/inbox"].navbtn .navcount')?.textContent === '2', { timeout: 15000 });
  await desk.waitForFunction(() => !document.querySelector('.thread.on .unread'), { timeout: 15000 });
  await shot(desk, '17-desk-thread');
  ok('Opening Arta K. shows the reply sent from Instagram and her question; the thread is now read (nav 3 → 2)');

  // ── Demo reply composer never sends ───────────────────────────────────────────────────────
  const threadId = Number(new URL(desk.url()).searchParams.get('thread'));
  await desk.type('input[aria-label="Demo reply"]', 'Po, e sjellim te hyrja B.');
  await desk.click('.compose button[type="submit"]');
  await waitText(desk, 'Demo reply, not sent');
  const afterReply = await staff(desk, `staff/inbox/threads/${threadId}`);
  if (afterReply.body.messages.length !== 2) throw new Error('A demo reply reached the server');
  ok('“Save reply” shows a demo bubble marked “not sent”; the server still has exactly 2 messages');

  // ── Drafts and scroll survive polling and switching conversations ─────────────────────────
  await desk.type('input[aria-label="Demo reply"]', 'Draft për Artën');
  await (await desk.waitForSelector('nav[aria-label="Conversations"] .thread ::-p-text(Elira M.)')).click();
  await waitText(desk, 'Përshëndetje! A është nisur porosia ime?');
  await (await desk.waitForSelector('nav[aria-label="Conversations"] .thread ::-p-text(Arta K.)')).click();
  await desk.waitForSelector('.chatlog .bubble.demo');
  await sleep(9000); // at least one polling cycle
  const draft = await desk.$eval('input[aria-label="Demo reply"]', (i) => i.value);
  if (draft !== 'Draft për Artën') throw new Error(`Draft lost: “${draft}”`);
  ok('An unsent draft survives switching conversations and a polling refresh');

  // ── Linking an order is an explicit admin action ──────────────────────────────────────────
  const orders = await staff(desk, 'staff/orders?scope=all');
  const number = orders.body?.[0]?.number;
  if (!number) throw new Error('No order to link; run the first-order check first');
  await desk.type('.linkform input', String(number));
  await desk.click('.linkform button[type="submit"]');
  await waitText(desk, `Order #${number}`);
  const linked = await staff(desk, `staff/inbox/threads/${threadId}`);
  if (linked.body.order_number !== number || linked.body.linked_by !== ADMIN_USER) throw new Error('Link not recorded with the admin');
  await (await desk.waitForSelector('.threadactions ::-p-text(Unlink)')).click();
  await desk.waitForSelector('.linkform input');
  ok(`Admin linked the conversation to order #${number} (recorded as ${ADMIN_USER}), then unlinked it`);

  // ── Channels dialog tells the truth ───────────────────────────────────────────────────────
  await desk.click('::-p-text(Channels)');
  await desk.waitForSelector('dialog.modal[open] .connection');
  const pills = await desk.$$eval('dialog.modal .connhead', (els) => els.map((e) => `${e.querySelector('b').textContent}: ${e.querySelector('.count').textContent}`));
  if (JSON.stringify(pills) !== JSON.stringify(['Instagram: Demo', 'WhatsApp: Demo', 'Viber: Demo'])) throw new Error(`Unexpected states ${JSON.stringify(pills)}`);
  await waitText(desk, 'unsigned or wrongly signed');
  await desk.click('dialog.modal .connection summary');
  await waitText(desk, '/webhooks/instagram');
  await waitText(desk, 'INSTAGRAM_APP_SECRET');
  await shot(desk, '18-desk-channels');
  await desk.keyboard.press('Escape');
  await desk.waitForSelector('dialog.modal:not([open])');
  ok('Channels: all three “Demo” on this development server, with the refused unsigned request and missing settings listed');

  // ── Phone-sized desk ──────────────────────────────────────────────────────────────────────
  const phone = await context.newPage();
  await phone.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const elira = (await staff(desk, 'staff/inbox/threads?channel=whatsapp')).body.find((t) => t.display_name === 'Elira M.');
  await phone.goto(`${DESK}/inbox?thread=${elira.id}`, { waitUntil: 'networkidle2' });
  await phone.waitForSelector('.chatlog .bubble');
  await shot(phone, '19-desk-inbox-telefon');
  ok('Inbox works on a phone-sized screen (single column, thread scrolled into view)');

  console.log(`\nAll ${step} inbox checks passed. Screenshots: ${SHOTS}`);
} catch (error) {
  await desk.screenshot({ path: `${SHOTS}inbox-failure.png` }).catch(() => {});
  console.error(`\n✗ Inbox check failed after step ${step}: ${error.message}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
