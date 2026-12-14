import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch(); let bad = 0;
for (const w of [1024, 1180, 1240, 1241, 1280, 1366, 1440]) for (const lang of ['sq', 'en']) for (const path of ['/', '/robot', '/rezultatet', '/falas', '/affiliate', '/terms-of-service', '/giveaways', '/pagesa']) {
  const c = await b.newContext({ viewport: { width: w, height: 800 } }); await c.addInitScript((l) => localStorage.setItem('gg_lang', l), lang);
  const p = await c.newPage(); await p.goto('http://localhost:3100' + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(700);
  const r = await p.evaluate(() => { const row = document.querySelector('header > div') || document.querySelector('header'); const kids = [...row.children].filter((x) => getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0 && getComputedStyle(x).position !== 'absolute');
    const tops = new Set(kids.map((x) => Math.round(x.getBoundingClientRect().top + x.getBoundingClientRect().height / 2) >> 3)); return { rows: tops.size, h: Math.round(row.getBoundingClientRect().height), over: document.documentElement.scrollWidth - innerWidth }; });
  if (r.rows > 1 || r.over > 0 || r.h > (path === "/robot" ? 90 : 80)) { bad++; console.log('  ✗', w, lang, path, JSON.stringify(r)); }
  await c.close();
}
await b.close(); console.log(bad ? bad + ' problems' : 'header fits on one row at all widths');
