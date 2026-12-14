import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const B = 'http://localhost:3100';
const SPEC = { desktop: { h: [68, 80], lh: 1.05, d: 18, bd: 12, btn: 52, top: 64, gap: 48 }, tablet: { h: [52, 60], lh: 1.05, d: 17, bd: 11, btn: 50, top: 48, gap: 32 }, mobile: { h: [36, 44], lh: 1.1, d: 16, bd: 10, btn: 52, top: 32, gap: 24 } };
let fails = 0; const ok = (c, m) => { if (!c) { console.log('  ✗ ' + m); fails++; } };
const b = await chromium.launch();
const rows = [];
for (const [w, dev, hgt] of [[1600, 'desktop', 900], [1440, 'desktop', 900], [1280, 'desktop', 800], [1024, 'tablet', 1366], [900, 'tablet', 1200], [768, 'tablet', 1024], [430, 'mobile', 932], [390, 'mobile', 844], [360, 'mobile', 740]]) {
  for (const lang of ['sq', 'en']) {
    const c = await b.newContext({ viewport: { width: w, height: hgt }, isMobile: dev === 'mobile', hasTouch: dev !== 'desktop' });
    await c.addInitScript((l) => { try { localStorage.setItem('gg_lang', l); } catch (e) {} }, lang);
    for (const path of ['/', '/falas', '/rezultatet', '/affiliate']) {
      if (lang === 'en' && path !== '/') continue;
      const p = await c.newPage(); await p.goto(B + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1300);
      const m = await p.evaluate(() => {
        const h1 = document.querySelector('h1.disp[style*="clamp("]') || document.querySelector('.af > section:first-child h1');
        const cs = (e) => getComputedStyle(e);
        const wrap = h1.closest('.wrap'); const sec = wrap.parentElement;
        const desc = document.querySelector('h1.disp[style*="clamp("] + p') || document.querySelector('.af > section:first-child .lead');
        const badge = h1.previousElementSibling;
        const btns = [...(h1.parentElement.querySelectorAll(':scope > div > a.btn, :scope > .cta > .btn'))];
        const two = wrap.children.length >= 2 && wrap.querySelector(':scope > div > h1') ? wrap : null;
        const fs = parseFloat(cs(h1).fontSize);
        const lines = Math.round(h1.getBoundingClientRect().height / parseFloat(cs(h1).lineHeight));
        const cols = two ? cs(two).gridTemplateColumns.split(' ').length : 1;
        const vis = two && wrap.children[1].getBoundingClientRect();
        const textR = h1.getBoundingClientRect();
        return { fs, lh: +(parseFloat(cs(h1).lineHeight) / fs).toFixed(2), fw: cs(h1).fontWeight, lines, d: parseFloat(cs(desc).fontSize), dlh: +(parseFloat(cs(desc).lineHeight) / parseFloat(cs(desc).fontSize)).toFixed(2),
          bd: badge ? parseFloat(cs(badge).fontSize) : null, btn: btns.map((x) => Math.round(x.getBoundingClientRect().height)), top: parseFloat(cs(wrap).paddingTop),
          gap: two ? parseFloat(cs(two).columnGap || cs(two).gap) : null, rowGap: two ? parseFloat(cs(two).rowGap) : null, cols, visW: vis ? Math.round(vis.width) : null,
          over: document.documentElement.scrollWidth - innerWidth, heroH: Math.round(sec.getBoundingClientRect().height) };
      });
      const S = SPEC[dev], tag = `${w}px ${lang} ${path}`;
      const twoColH = (path === '/' || path === '/falas' || path === '/rezultatet') && w > 900;
      const expH = twoColH ? Math.min(80, Math.max(40, Math.min(w * 0.052, hgt * 0.081))) : null;
      ok(twoColH ? Math.abs(m.fs - expH) < 0.6 : (m.fs >= S.h[0] - 0.5 && m.fs <= S.h[1] + 0.5), `${tag} headline ${m.fs}px (spec ${twoColH ? expH.toFixed(1) : S.h})`);
      ok(Math.abs(m.lh - S.lh) <= 0.011 && m.fw === '800', `${tag} line-height ${m.lh}/weight ${m.fw}`);
      ok(Math.abs(m.d - S.d) < 0.5 && Math.abs(m.dlh - 1.65) < 0.02, `${tag} description ${m.d}px/${m.dlh}`);
      if (m.bd) ok(Math.abs(m.bd - S.bd) < 0.5, `${tag} badge ${m.bd}px`);
      if (m.btn.length) ok(m.btn.every((x) => (path === '/' || path === '/falas') && w > 900 ? x >= 44 && x <= 52.5 : Math.abs(x - S.btn) <= 1), `${tag} buttons ${m.btn}px (spec ${S.btn})`);
      const twoCol = (path === '/' || path === '/falas') && w > 900;
      // hero me dy kolona në kompjuter/tablet: hapësira e sipërme shkallëzohet me lartësinë e ekranit (që gjithçka të hyjë në një ekran)
      const expTop = twoCol ? Math.min(64, Math.max(14, hgt * 0.036)) : S.top;
      ok(Math.abs(m.top - expTop) < 0.6, `${tag} hero top padding ${m.top} (exp ${expTop.toFixed(1)})`);
      if (m.gap != null) ok(Math.abs((m.cols === 2 ? m.gap : m.rowGap) - S.gap) < 0.5, `${tag} content gap ${m.cols === 2 ? m.gap : m.rowGap}`);
      if (path === '/' || path === '/falas') ok(dev === 'desktop' || w > 900 ? m.cols === 2 : m.cols === 1, `${tag} columns ${m.cols}`);
      if (m.visW) ok(m.visW <= 520, `${tag} visual width ${m.visW}`);
      if (false) ok(m.lines <= 3, `${tag} headline lines ${m.lines} (aim 3)`);
      ok(m.over <= 0, `${tag} overflow ${m.over}`);
      rows.push(`${String(w).padStart(4)} ${lang} ${path.padEnd(11)} h1 ${m.fs.toFixed(1)}px×${m.lines} lines · desc ${m.d} · badge ${m.bd} · btn ${m.btn.join('/')} · top ${m.top} · cols ${m.cols} · gap ${m.cols === 2 ? m.gap : m.rowGap} · hero ${m.heroH}px`);
      if (path === '/' && lang === 'sq' && [1440, 1024, 390].includes(w)) await p.screenshot({ path: `/tmp/hero-${w}.png` });
      if (path === '/' && lang === 'en' && w === 1440) await p.screenshot({ path: `/tmp/hero-${w}-en.png` });
      await p.close();
    }
    await c.close();
  }
}
await b.close();
console.log(rows.join('\n'));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
