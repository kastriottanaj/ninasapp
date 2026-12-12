// Renders the Google Play listing graphics from the same brand mark as the app icon.
//   node tools/make-store-assets.mjs
// Output: docs/store/assets/play-icon-512.png (512×512) and play-feature-graphic.jpg (1024×500).
// The App Store icon is the app icon itself: apps/mobile/assets/brand/icon.png (1024×1024, no alpha).
// Replace with renders from the owner's logo master before submission (docs/owner-checklist.md).
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => join(root, 'docs/store/assets', p);
mkdirSync(out(''), { recursive: true });
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FOREST = '#113E2B';
const CREAM = '#F5E8CF';
const SAGE = '#C9D6B5';
const font = (pkg, file) => readFileSync(join(root, `apps/mobile/node_modules/@expo-google-fonts/${pkg}/${file}`)).toString('base64');
const fontCss =
  `@font-face{font-family:G;src:url(data:font/ttf;base64,${font('gelasio', '700Bold/Gelasio_700Bold.ttf')})}` +
  `@font-face{font-family:I;src:url(data:font/ttf;base64,${font('inter', '500Medium/Inter_500Medium.ttf')})}`;
const cutlery = (color, size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 18M8.5 3.2 6 5.8a2 2 0 0 0 0 2.8L7.6 10M10.8 5.4l-2.4 2.6M19 3 5 21M15.5 3.2c2 .6 3.2 2.3 2.6 4.3L16.4 9"/></svg>`;
const mark = (color, px) =>
  `<div style="display:flex;flex-direction:column;align-items:center;gap:${px * 0.12}px">${cutlery(color, px * 0.62)}<div style="font:700 ${px}px/1 G;letter-spacing:${px * 0.08}px;color:${color};padding-left:${px * 0.08}px">NINA’S</div></div>`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();
async function render(file, w, h, body, type = 'png') {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><style>${fontCss}html,body{margin:0;width:${w}px;height:${h}px;background:${FOREST}}</style></head><body>${body}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file), type, ...(type === 'jpeg' ? { quality: 92 } : {}), clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote docs/store/assets/' + file);
}

await render('play-icon-512.png', 512, 512, `<div style="width:512px;height:512px;display:grid;place-items:center">${mark(CREAM, 89)}</div>`);
await render(
  'play-feature-graphic.jpg',
  1024,
  500,
  `<div style="width:1024px;height:500px;display:grid;place-items:center;text-align:center">
     <div style="display:grid;gap:30px;justify-items:center">${mark(CREAM, 118)}
       <div style="font:500 30px/1.3 I;color:${SAGE};letter-spacing:.2px">Porosit pa llogari · Paguaj në dorë</div>
     </div>
   </div>`,
  'jpeg',
);
await browser.close();
