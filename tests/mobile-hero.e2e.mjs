import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const B = 'http://localhost:3100';
let fails = 0; const ok = (c, m) => { if (!c) { console.log('  ✗ ' + m); fails++; } };
const b = await chromium.launch();
for (const w of [320, 375, 390, 430]) {
  const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 800 } });
  await c.addInitScript(() => { try { localStorage.setItem('gg_lang', 'sq'); } catch (e) {} });
  for (const path of ['/', '/falas', '/rezultatet', '/affiliate', '/robot', '/pagesa', '/giveaways', '/terms-of-service']) {
    const p = await c.newPage(); await p.goto(B + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(900);
    const m = await p.evaluate(() => {
      const q = (s) => document.querySelector(s); const cs = (e) => e && getComputedStyle(e);
      const h1 = q('h1.disp[style*="clamp("]'); const desc = h1 && h1.nextElementSibling; const badge = h1 && h1.previousElementSibling;
      const mark = q('header img[src*="logo-mark"]'); const menu = q('#gg-menu-btn'); const flags = q('#gg-lang'); const comp = q('#gg-lang-m');
      const cta = h1 && [...h1.parentElement.querySelectorAll(':scope > div')].find((d) => d.querySelector(':scope > a.btn'));
      const wrap = h1 && h1.closest('.wrap');
      const grid = q('[aria-hidden="true"][style*="linear-gradient(90deg"][style*="background-size"]');
      return {
        over: document.documentElement.scrollWidth - innerWidth,
        h1: h1 ? [parseFloat(cs(h1).fontSize), cs(h1).fontWeight, (parseFloat(cs(h1).lineHeight) / parseFloat(cs(h1).fontSize)).toFixed(2), (parseFloat(cs(h1).letterSpacing) / parseFloat(cs(h1).fontSize)).toFixed(3)] : null,
        desc: desc && desc.tagName === 'P' ? [parseFloat(cs(desc).fontSize), (parseFloat(cs(desc).lineHeight) / parseFloat(cs(desc).fontSize)).toFixed(2)] : null,
        badge: badge && badge.classList.contains('mono') ? parseFloat(cs(badge).fontSize) : null,
        pad: wrap ? parseFloat(cs(wrap).paddingLeft) : null,
        mark: mark ? Math.round(mark.getBoundingClientRect().height) : null,
        menu: menu && cs(menu).display !== 'none' ? [Math.round(menu.getBoundingClientRect().width), Math.round(menu.getBoundingClientRect().height)] : null,
        flagsHidden: !flags || cs(flags).display === 'none', compact: !!comp && cs(comp).display !== 'none',
        cta: cta ? [...cta.querySelectorAll(':scope > a.btn')].map((a) => Math.round(a.getBoundingClientRect().width / cta.getBoundingClientRect().width * 100)) : null,
        grid: grid ? cs(grid).opacity : null,
        sticky: cs(q('header')).position,
        statsFit: [...document.querySelectorAll('h1.disp ~ div[style*="repeat(3"] p.disp')].every((e) => e.scrollWidth <= e.parentElement.clientWidth),
        tabsRow: (() => { const t = [...document.querySelectorAll('[role="group"] > .tab')].filter((x) => x.parentElement.children.length === 3); return !t.length || new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1; })(),
      };
    });
    const tag = `${w} ${path}`;
    ok(m.over <= 0, `${tag} horizontal overflow ${m.over}px`);
    if (m.h1) { ok(m.h1[0] >= 36 && m.h1[0] <= 44 && m.h1[1] === '800' && Math.abs(+m.h1[2] - 1.1) < 0.011 && Math.abs(+m.h1[3] + 0.045) < 0.003, `${tag} headline ${JSON.stringify(m.h1)}`); }
    if (m.desc) ok(Math.abs(m.desc[0] - 16) < 0.5 && Math.abs(+m.desc[1] - 1.65) < 0.02, `${tag} description ${JSON.stringify(m.desc)}`);
    if (m.badge) ok(Math.abs(m.badge - 10) < 0.5, `${tag} badge ${m.badge}`);
    if (m.pad != null) ok(m.pad >= 20 && m.pad <= 24, `${tag} padding ${m.pad}`);
    if (m.mark) ok(m.mark <= 30, `${tag} logo ${m.mark}px`);
    if (m.menu) ok(m.menu[0] >= 44 && m.menu[1] >= 44, `${tag} menu ${m.menu}`);
    if (path !== '/giveaways') ok(m.flagsHidden && m.compact, `${tag} compact language selector`);
    if (m.cta) ok(m.cta.every((x) => x >= 99), `${tag} CTA widths ${m.cta}%`);
    if (m.grid) ok(+m.grid <= 0.3, `${tag} grid opacity ${m.grid}`);
    ok(m.sticky === 'sticky', `${tag} header sticky`);
    ok(m.statsFit, `${tag} stats numbers fit`); ok(m.tabsRow, `${tag} period tabs on one row`);
    if (w === 390 && (path === '/' || path === '/rezultatet' || path === '/falas')) await p.screenshot({ path: `/tmp/mh-${path.replace(/\W/g, '') || 'home'}.png` });
    if (w === 390 && path === '/') console.log('390 / →', JSON.stringify(m));
    await p.close();
  }
  await c.close();
}
// zgjedhësi i gjuhës funksionon
const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); await p.goto(B + '/'); await p.waitForTimeout(800);
const l0 = await p.textContent('#gg-lang-m > button');
await p.click('#gg-lang-m > button'); await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/mh-lang.png' });
const target = /EN/.test(l0) ? 'Shqip' : 'English';
await p.click(`#gg-lang-m li button:has-text("${target}")`); await p.waitForLoadState('load'); await p.waitForTimeout(1000);
const l1 = await p.textContent('#gg-lang-m > button');
ok(l0 !== l1, `language switch ${l0} → ${l1}`);
const desk = await b.newContext({ viewport: { width: 1280, height: 800 } }); const pd = await desk.newPage(); await pd.goto(B + '/'); await pd.waitForTimeout(800);
ok(await pd.evaluate(() => getComputedStyle(document.querySelector('#gg-lang')).display !== 'none' && getComputedStyle(document.querySelector('#gg-lang-m')).display === 'none'), 'desktop keeps the two flags');
ok(await pd.evaluate(() => parseFloat(getComputedStyle(document.querySelector('h1.disp')).fontSize)) > 60, 'desktop headline unchanged (large)');
await b.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
