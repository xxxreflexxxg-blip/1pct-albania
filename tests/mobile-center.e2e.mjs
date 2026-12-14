import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const F = '/tmp/fonts/node_modules/@fontsource-variable/';
const files = { 'sora-latin': F + 'sora/files/sora-latin-wght-normal.woff2', 'sora-ext': F + 'sora/files/sora-latin-ext-wght-normal.woff2', 'inter-latin': F + 'inter/files/inter-latin-wght-normal.woff2', 'inter-ext': F + 'inter/files/inter-latin-ext-wght-normal.woff2', 'jb-latin': F + 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'jb-ext': F + 'jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2' };
const face = (fam, k, range) => `@font-face{font-family:'${fam}';font-weight:100 900;font-display:block;src:url(https://fonts.gstatic.com/local/${k}.woff2) format('woff2');unicode-range:${range}}`;
const L = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2190-2199,U+2212,U+2215', E = 'U+0100-024F,U+0259,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20CF,U+2113,U+2C60-2C7F,U+A720-A7FF';
const CSS = [face('Sora', 'sora-latin', L), face('Sora', 'sora-ext', E), face('Inter', 'inter-latin', L), face('Inter', 'inter-ext', E), face('JetBrains Mono', 'jb-latin', L), face('JetBrains Mono', 'jb-ext', E)].join('\n');
const shot = process.argv[2];
const b = await chromium.launch();
let total = 0;
for (const w of [320, 375, 390, 430]) {
  const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 800 }, deviceScaleFactor: 1 });
  await c.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: CSS }));
  await c.route('https://fonts.gstatic.com/local/**', (r) => r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(files[r.request().url().split('/').pop().replace('.woff2', '')]) }));
  await c.addInitScript(() => localStorage.setItem('gg_lang', 'sq'));
  for (const path of ['/', '/robot', '/rezultatet', '/falas', '/affiliate', '/giveaways']) {
    const p = await c.newPage(); await p.goto('http://localhost:3100' + path, { waitUntil: 'networkidle' }).catch(() => {});
    for (let y = 0; y < 9000; y += 300) { await p.mouse.wheel(0, 300); await p.waitForTimeout(25); }
    await p.waitForTimeout(900); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    const res = await p.evaluate(() => {
      const TOL = 4, out = [];
      const skip = (el) => !el || el.matches('.gw-win > div, li[style*="display: flex"], .btn, .kol-card, .kol-card *, .kol-list li') || el.closest('header, [aria-hidden="true"], .marquee, .terms, svg, canvas, select, input, textarea, script, style, [style*="overflow-x: auto"], #gg-dd') ||
        [...(function* () { let n = el; while (n && n !== document.body) { yield n; n = n.parentElement; } })()].some((n) => { const s = getComputedStyle(n); return s.position === 'absolute' || s.position === 'fixed' || s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0; });
      const box = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return { l: r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth), r: r.right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth) }; };
      const isInline = (el) => /^inline($|-block|-flex|-grid)?$/.test(getComputedStyle(el).display) && getComputedStyle(el).display === 'inline';
      const label = (el, t) => (el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') + ' "' + (t || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34) + '"');
      const blockish = (el) => /^(block|flex|grid|list-item|table|flow-root)$/.test(getComputedStyle(el).display);
      const flexy = (el) => /flex|grid/.test(getComputedStyle(el).display);
      const lines = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); const m = new Map();
        for (const rc of rg.getClientRects()) { if (rc.width < 1 || rc.height < 4) continue; const k = Math.round(rc.top + rc.height / 2) >> 3;
          const o = m.get(k) || { l: 1e9, r: -1e9 }; o.l = Math.min(o.l, rc.left); o.r = Math.max(o.r, rc.right); m.set(k, o); } return [...m.values()]; };
      for (const el of document.querySelectorAll('body *')) {
        if (skip(el)) continue;
        const bx = box(el), W = bx.r - bx.l; if (W <= 0) continue;
        if (flexy(el)) {
          const s = getComputedStyle(el); if (s.display.includes('flex') && s.flexDirection.startsWith('column')) {
            for (const k of el.children) { if (skip(k)) continue; const r = k.getBoundingClientRect(); if (r.width && W - r.width > 8 && Math.abs((r.left - bx.l) - (bx.r - r.right)) > TOL) out.push('colitem ' + label(k) + ` L${Math.round(r.left - bx.l)}/R${Math.round(bx.r - r.right)}`); }
            continue; }
          const rg = document.createRange(); rg.selectNodeContents(el); const u = rg.getBoundingClientRect();
          if (u.width && W - u.width > 8 && Math.abs((u.left - bx.l) - (bx.r - u.right)) > TOL) out.push('group ' + label(el) + ` L${Math.round(u.left - bx.l)}/R${Math.round(bx.r - u.right)}`);
          continue; }
        if (!blockish(el)) continue;
        // rreshtat e tekstit të vetë bllokut (vetëm nëse ka tekst/inline direkt)
        const ls = getComputedStyle(el); const marker = ls.display === 'list-item' && ls.listStyleType !== 'none' && (ls.listStylePosition === 'inside' || el.tagName === 'SUMMARY');
        if (!marker && el.tagName !== 'TABLE' && [...el.childNodes].some((c) => (c.nodeType === 3 && c.textContent.trim()) || (c.nodeType === 1 && !blockish(c) && !skip(c) && getComputedStyle(c).position !== 'absolute'))) {
          for (const ln of lines(el)) { if (W - (ln.r - ln.l) > 8 && Math.abs((ln.l - bx.l) - (bx.r - ln.r)) > TOL) { out.push('text ' + label(el) + ` L${Math.round(ln.l - bx.l)}/R${Math.round(bx.r - ln.r)}`); break; } } }
        // bllok më i ngushtë se prindi bllok
        const P = el.parentElement; if (P && !skip(P) && blockish(P) && !flexy(P)) { const r = el.getBoundingClientRect(), pb = box(P);
          if (r.width && (pb.r - pb.l) - r.width > 8 && Math.abs((r.left - pb.l) - (pb.r - r.right)) > TOL) out.push('block ' + label(el) + ` L${Math.round(r.left - pb.l)}/R${Math.round(pb.r - r.right)}`); }
      }
      const over = document.documentElement.scrollWidth - innerWidth;
      const justify = [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).textAlign === 'justify').length;
      return { out: [...new Set(out)], over, justify };
    });
    total += res.out.length + (res.over > 0 ? 1 : 0) + res.justify;
    console.log(`${res.out.length || res.over > 0 || res.justify ? '✗' : '✓'} ${w} ${path}  off-centre:${res.out.length} overflow:${res.over} justify:${res.justify}`);
    for (const x of res.out.slice(0, 8)) console.log('      ' + x);
    if (shot && w === 390) await p.screenshot({ path: `${shot}/${path.replace(/\W/g, '') || 'home'}.png`, fullPage: true });
    await p.close();
  }
  await c.close();
}
await b.close(); console.log('TOTAL issues:', total);
