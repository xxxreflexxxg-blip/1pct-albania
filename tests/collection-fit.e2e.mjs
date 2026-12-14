import fs from 'fs';
import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const F = '/tmp/fonts/node_modules/@fontsource-variable/';
const files = { 'sora-latin': F + 'sora/files/sora-latin-wght-normal.woff2', 'sora-ext': F + 'sora/files/sora-latin-ext-wght-normal.woff2', 'inter-latin': F + 'inter/files/inter-latin-wght-normal.woff2', 'inter-ext': F + 'inter/files/inter-latin-ext-wght-normal.woff2', 'jb-latin': F + 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'jb-ext': F + 'jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2' };
const face = (fam, k, range) => `@font-face{font-family:'${fam}';font-weight:100 900;font-display:block;src:url(https://fonts.gstatic.com/local/${k}.woff2) format('woff2');unicode-range:${range}}`;
const L = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2190-2199,U+2212,U+2215', E = 'U+0100-024F,U+0259,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20CF,U+2113,U+2C60-2C7F,U+A720-A7FF';
const CSS = [face('Sora', 'sora-latin', L), face('Sora', 'sora-ext', E), face('Inter', 'inter-latin', L), face('Inter', 'inter-ext', E), face('JetBrains Mono', 'jb-latin', L), face('JetBrains Mono', 'jb-ext', E)].join('\n');
const out = process.argv[2];
const b = await chromium.launch();
const sizes = [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,800],[1280,720],[1024,768],[820,1180],[768,1024],[430,932],[390,844],[375,667],[320,640]];
for (const [w,h] of sizes) {
  const c = await b.newContext(w <= 640 ? { ...devices['iPhone 13'], viewport: { width: w, height: h }, deviceScaleFactor: 1 } : { viewport: { width: w, height: h } });
  await c.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: CSS }));
  await c.route('https://fonts.gstatic.com/local/**', (r) => r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(files[r.request().url().split('/').pop().replace('.woff2', '')]) }));
  await c.addInitScript(() => localStorage.setItem('gg_lang', 'sq'));
  const p = await c.newPage(); await p.goto('http://localhost:3100/', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('#koleksioni').scrollIntoView()); await p.waitForTimeout(1600);
  const r = await p.evaluate(() => { const s = document.querySelector('#koleksioni'); const R = s.getBoundingClientRect();
    const img = s.querySelector('img'); const ir = img.parentElement.getBoundingClientRect();
    return { secH: Math.round(R.height), imgH: Math.round(ir.height), imgW: Math.round(ir.width), over: document.documentElement.scrollWidth - innerWidth }; });
  console.log(`${w}x${h}`, JSON.stringify(r), r.secH <= h ? 'FITS' : 'over by ' + (r.secH - h));
  if (out) { if (w <= 640) await p.locator('#koleksioni').screenshot({ path: `${out}/kol-${w}x${h}.png` }); else await p.screenshot({ path: `${out}/kol-${w}x${h}.png` }); }
  await c.close();
}
await b.close();
