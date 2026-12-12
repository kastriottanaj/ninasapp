// Regenerates the mobile brand assets from the design kit. Requires Google Chrome.
//   node tools/make-brand-assets.mjs
// The wordmark is re-set in Gelasio Bold (SIL OFL; metric-compatible with the Georgia used by the
// reference demos) because the supplied ninas-wordmark.webp is only 190×63 px. Replace these files
// with renders from the owner's logo master before a store release (docs/owner-checklist.md).
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => join(root, 'apps/mobile/assets', p);
mkdirSync(out('brand'), { recursive: true });
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FOREST = '#113E2B';
const CREAM = '#F5E8CF';
const gelasio = readFileSync(join(root, 'apps/mobile/node_modules/@expo-google-fonts/gelasio/700Bold/Gelasio_700Bold.ttf')).toString('base64');
const heroWebp = readFileSync(join(root, 'design/food/burger-hero.webp')).toString('base64');

const fontCss = `@font-face{font-family:G;src:url(data:font/ttf;base64,${gelasio});font-weight:700}`;
// Crossed fork and knife, as on the Instagram profile mark.
const cutlery = (color, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 18M8.5 3.2 6 5.8a2 2 0 0 0 0 2.8L7.6 10M10.8 5.4l-2.4 2.6M19 3 5 21M15.5 3.2c2 .6 3.2 2.3 2.6 4.3L16.4 9"/></svg>`;
const mark = (color, wordPx, withCutlery = true) =>
  `<div style="display:flex;flex-direction:column;align-items:center;gap:${wordPx * 0.12}px">${withCutlery ? cutlery(color, wordPx * 0.62) : ''}<div style="font:700 ${wordPx}px/1 G;letter-spacing:${wordPx * 0.08}px;color:${color};padding-left:${wordPx * 0.08}px">NINA’S</div></div>`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();

async function render(file, w, h, body, { transparent = false, scale = 1 } = {}) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.setContent(`<!doctype html><html><head><style>${fontCss}html,body{margin:0;width:${w}px;height:${h}px;background:${transparent ? 'transparent' : FOREST}}.c{width:100%;height:100%;display:grid;place-items:center}</style></head><body><div class="c">${body}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file), omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', file);
}

await render('brand/icon.png', 1024, 1024, mark(CREAM, 178));
await render('brand/adaptive-foreground.png', 1024, 1024, mark(CREAM, 132), { transparent: true });
await render('brand/adaptive-monochrome.png', 1024, 1024, mark('#FFFFFF', 132), { transparent: true });
await render('brand/splash-wordmark.png', 600, 200, mark(CREAM, 120, false), { transparent: true });
await render('brand/favicon.png', 48, 48, mark(CREAM, 9, false));
await render('brand/wordmark-forest.png', 600, 160, mark(FOREST, 110, false), { transparent: true });

// Text-free crop of the hero photo: the supplied banner has "Nina’s Burger" and "3,50 €" baked
// in, so the app rebuilds the banner with live text over this crop (x ≥ 150 px holds no text).
await page.setViewport({ width: 274, height: 184, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><body style="margin:0"><canvas id="c" width="274" height="184"></canvas><script>
  const img=new Image();img.onload=()=>{const c=document.getElementById('c').getContext('2d');c.drawImage(img,150,0,274,184,0,0,274,184);
  const p=c.getImageData(2,8,1,1).data;window.edge='rgb('+p[0]+','+p[1]+','+p[2]+')';window.done=true};img.src='data:image/webp;base64,${heroWebp}';
</script></body></html>`);
await page.waitForFunction('window.done === true');
console.log('hero crop left-edge colour (use as hero background):', await page.evaluate('window.edge'));
await page.screenshot({ path: out('food/burger-hero-photo.png'), clip: { x: 0, y: 0, width: 274, height: 184 } });
console.log('wrote food/burger-hero-photo.png');
await browser.close();
