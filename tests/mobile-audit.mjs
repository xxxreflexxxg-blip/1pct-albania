import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const B = 'http://localhost:3100';
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
const out = process.argv[2] || '/tmp/mob'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const sizes = [['se1', { width: 320, height: 568 }], ['ip13', { width: 390, height: 844 }], ['big', { width: 430, height: 932 }]];
// faqet: gjej një giveaway aktiv me shumë dhurata dhe një të përfunduar me shumë fitues
const probe = await (await b.newContext()).newPage();
await probe.goto(B + '/giveaways');
const act = await probe.locator('section:has(#h-active) article a.stretch').first().getAttribute('href');
const done = await probe.locator('section:has(#h-prev) article', { hasText: 'Mega' }).locator('a.stretch').first().getAttribute('href').catch(() => null)
  || await probe.locator('section:has(#h-prev) article a.stretch').first().getAttribute('href');
const ac = await b.newContext(); await ac.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const ap = await ac.newPage(); await ap.goto(B + '/admin/giveaways');
const ids = [...new Set((await ap.content()).match(/\/admin\/giveaways\/(\d+)/g))].map((x) => +x.split('/').pop());
const megaId = await ap.locator('a.card', { hasText: 'Mega' }).first().getAttribute('href').then((h) => h && +h.split('/').pop()).catch(() => null);
const actAdmin = await ap.locator('a.card', { hasText: 'Live' }).first().getAttribute('href').catch(() => null);
const pages = [['list', '/giveaways', false], ['active', act, false], ['done', done, false], ['verify', '/giveaways/verify?t=xxxxxxxxxxxxxxxxxxxxxxxxx', false],
  ['adm-list', '/admin/giveaways', true], ['adm-new', '/admin/giveaways/new', true], ['adm-done', `/admin/giveaways/${megaId || ids[0]}`, true], ['adm-active', actAdmin, true], ['live', `/admin/giveaways/${megaId || ids[0]}/live`, true]];
const report = [];
for (const [dn, vp] of sizes) {
  for (const [name, path, admin] of pages) {
    if (!path) continue;
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: vp, extraHTTPHeaders: { 'x-forwarded-for': `10.7.${Math.floor(Math.random() * 200)}.9` } });
    if (admin) await c.addCookies([{ name: 'gg_session', value: tok, url: B }]);
    const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(B + path); await p.waitForTimeout(900);
    const scan = async (label) => {
      const r = await p.evaluate(() => {
        const W = innerWidth, res = { overflowX: document.documentElement.scrollWidth - W, wide: [], small: [], clipped: [] };
        for (const el of document.querySelectorAll('body *')) {
          const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
          let anc = el.parentElement, scroller = false; while (anc) { const o = getComputedStyle(anc).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scroller = true; break; } anc = anc.parentElement; }
          const id = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 2).join('.') : '') + ' "' + (el.textContent || '').trim().slice(0, 30) + '"';
          if (!scroller && (r.right > W + 1 || r.left < -1)) res.wide.push(id + ` [${Math.round(r.left)}..${Math.round(r.right)}]`);
          if (/^(A|BUTTON|SUMMARY|INPUT|SELECT)$/.test(el.tagName) && r.height < 32 && !(el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'hidden'))) res.small.push(id + ` h${Math.round(r.height)}`);
          if (el.scrollWidth > el.clientWidth + 2 && s.overflowX === 'hidden' && !/ellipsis/.test(s.textOverflow) && el.children.length === 0) res.clipped.push(id);
        }
        res.wide = res.wide.slice(0, 8); res.small = [...new Set(res.small)].slice(0, 10); res.clipped = res.clipped.slice(0, 5);
        return res;
      });
      report.push({ dev: dn, page: label, ...r, errs: [...errs] });
      await p.screenshot({ path: `${out}/${dn}-${label}.png`, fullPage: label !== 'live' && label !== 'modal' && label !== 'ok' });
    };
    await scan(name);
    if (name === 'live' && dn !== 'big') {
      await p.click('[data-start]', { force: true }); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/${dn}-live-spin.png` });
      await p.waitForSelector('.lv-reveal', { timeout: 20000 }); await p.waitForTimeout(1200); await scan('live-win');
    }
    if (name === 'active') {
      await p.click('[data-join]'); await p.waitForTimeout(600); await scan('modal');
    }
    await c.close();
  }
}
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
for (const r of report) {
  const bad = r.overflowX > 0 || r.wide.length || r.errs.length;
  console.log(`${bad ? '✗' : '·'} ${r.dev.padEnd(5)} ${r.page.padEnd(11)} overflowX=${r.overflowX} wide=${r.wide.length} small=${r.small.length} errs=${r.errs.length}`);
  if (r.wide.length) console.log('    wide:', r.wide.slice(0, 4).join(' | '));
  if (r.small.length && r.dev === 'ip13') console.log('    small:', r.small.slice(0, 6).join(' | '));
  if (r.errs.length) console.log('    errs:', r.errs[0]);
}
await b.close();
