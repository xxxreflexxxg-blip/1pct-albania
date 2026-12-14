import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const B = 'http://localhost:3100';
// rezolucione kompjuteri/laptopi (dritarja e shfletuesit, pa shiritat e tij)
const VPS = [[1024, 640], [1280, 600], [1280, 657], [1280, 720], [1280, 800], [1366, 657], [1366, 768], [1440, 760], [1440, 900], [1536, 730], [1536, 864], [1600, 900], [1680, 950], [1920, 960], [1920, 1080], [2560, 1300], [2560, 1440]];
let fails = 0; const rows = [];
const b = await chromium.launch();
// fontet e vërteta (Sora, Inter, JetBrains Mono) në vend të Google Fonts, që matjet të jenë si në faqen live
import fs from 'fs';
const F = '/tmp/fonts/node_modules/@fontsource-variable/';
const files = { 'sora-latin': F + 'sora/files/sora-latin-wght-normal.woff2', 'sora-ext': F + 'sora/files/sora-latin-ext-wght-normal.woff2', 'inter-latin': F + 'inter/files/inter-latin-wght-normal.woff2', 'inter-ext': F + 'inter/files/inter-latin-ext-wght-normal.woff2', 'jb-latin': F + 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'jb-ext': F + 'jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2' };
const face = (fam, k, range) => `@font-face{font-family:'${fam}';font-style:normal;font-weight:100 900;font-display:block;src:url(https://fonts.gstatic.com/local/${k}.woff2) format('woff2');unicode-range:${range}}`;
const L = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2190-2199,U+2212,U+2215', E = 'U+0100-024F,U+0259,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20CF,U+2113,U+2C60-2C7F,U+A720-A7FF';
const FONT_CSS = [face('Sora', 'sora-latin', L), face('Sora', 'sora-ext', E), face('Inter', 'inter-latin', L), face('Inter', 'inter-ext', E), face('JetBrains Mono', 'jb-latin', L), face('JetBrains Mono', 'jb-ext', E)].join('\n');
const realFonts = async (ctx) => {
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: FONT_CSS }));
  await ctx.route('https://fonts.gstatic.com/local/**', (r) => { const k = r.request().url().split('/').pop().replace('.woff2', ''); r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(files[k]) }); });
};
for (const [w, h] of VPS) for (const lang of ['sq', 'en']) for (const path of ['/', '/falas']) {
  if (lang === 'en' && path === '/falas') continue;
  const c = await b.newContext({ viewport: { width: w, height: h } }); await realFonts(c); await c.addInitScript((l) => localStorage.setItem('gg_lang', l), lang);
  const p = await c.newPage(); await p.goto(B + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(2600);
  if (w === 1440 && h === 900 && lang === 'sq' && path === '/') console.log('fonts:', await p.evaluate(() => ['Sora', 'Inter'].map((f) => f + '=' + document.fonts.check('800 40px ' + f)).join(' ')));
  const r = await p.evaluate(() => {
    const h1 = document.querySelector('h1.disp[style*="clamp("]'); const sec = h1.closest('section'); const hdr = document.querySelector('header > div');
    const hb = hdr.getBoundingClientRect().bottom;
    let maxB = 0, minT = 1e9, worst = '';
    for (const el of sec.querySelectorAll('*')) {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]') || el.classList.contains('spin')) continue;
      const rc = el.getBoundingClientRect(); if (!rc.width || !rc.height) continue;
      if (rc.bottom > maxB) { maxB = rc.bottom; worst = el.tagName + '.' + (el.className || '') + ' ' + (el.textContent || '').trim().slice(0, 20); }
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || el.tagName === 'IMG';
      if (own && rc.top < minT) minT = rc.top;
    }
    return { fold: innerHeight, contentBottom: Math.round(maxB), worst, headerBottom: Math.round(hb), firstContentTop: Math.round(minT), h1: parseFloat(getComputedStyle(h1).fontSize), over: document.documentElement.scrollWidth - innerWidth, cols: getComputedStyle(h1.closest('.wrap')).gridTemplateColumns.split(' ').length };
  });
  const okFit = r.contentBottom <= r.fold && r.firstContentTop >= r.headerBottom - 1 && r.over <= 0 && r.cols === 2;
  if (!okFit) { fails++; }
  rows.push(`${okFit ? '✓' : '✗'} ${w}×${h} ${lang} ${path.padEnd(7)} h1 ${r.h1.toFixed(1)}px · bottom ${r.contentBottom}/${r.fold} · top ${r.firstContentTop} vs header ${r.headerBottom}${okFit ? '' : ' · worst: ' + r.worst}`);
  if (path === '/' && lang === 'sq' && [[1280, 657], [1366, 768], [1440, 900], [1920, 1080]].some(([a, bb]) => a === w && bb === h)) await p.screenshot({ path: `/tmp/fold-${w}x${h}.png` });
  await c.close();
}
// telefoni: scroll natyral (hero nuk detyrohet në 100dvh)
const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }); const pm = await m.newPage(); await pm.goto(B + '/', { waitUntil: 'networkidle' }); await pm.waitForTimeout(1500);
const mh = await pm.evaluate(() => { const s = document.querySelector('h1.disp').closest('section'); return { h: s.getBoundingClientRect().height, minH: getComputedStyle(s).minHeight, doc: document.documentElement.scrollHeight }; });
rows.push(`${mh.minH === '0px' || mh.minH === 'auto' ? '✓' : '✗'} mobile 390×844: hero ${Math.round(mh.h)}px tall, min-height ${mh.minH}, page scrolls (${mh.doc}px)`);
if (!(mh.minH === '0px' || mh.minH === 'auto')) fails++;
await b.close();
console.log(rows.join('\n')); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
