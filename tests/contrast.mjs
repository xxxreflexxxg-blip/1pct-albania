import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const B = 'http://localhost:3100';
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'Owner', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const p0 = await c.newPage(); await p0.goto(B + '/admin/giveaways'); const gid = (await p0.locator('a.card', { hasText: 'Mega' }).first().getAttribute('href'));
await p0.goto(B + '/giveaways'); const gw = await p0.locator('section:has(#h-prev) article a.stretch').first().getAttribute('href');
const paths = ['/', '/robot', '/rezultatet', '/pagesa', '/falas', '/affiliate', '/terms-of-service', '/giveaways', gw, '/account/login', '/account/register', '/admin', '/admin/orders', '/admin/terms', '/admin/customers', '/admin/affiliates', '/admin/giveaways', gid, gid + '/live', '/admin/robots', '/admin/settings', '/admin/team', '/admin/login'];
let total = 0;
for (const path of paths) {
  const p = await c.newPage(); await p.goto(B + path, { waitUntil: 'networkidle' }).catch(() => {});
  await p.evaluate(async () => { const H = document.documentElement.scrollHeight; for (let y = 0; y < H; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
  await p.waitForTimeout(1200);
  // provo edhe gjendjet e zgjedhura te pagesa
  const bad = await p.evaluate(() => {
    const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
    const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (!own) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.display === 'none') continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (el.closest('[disabled],[aria-hidden="true"],.lv-strip,canvas,svg') ) continue;
      const fg = parse(cs.color); if (!fg || fg.a < 0.5) continue;
      if (cs.webkitTextFillColor && /rgba\(0, 0, 0, 0\)/.test(cs.webkitTextFillColor)) continue; // tekst me gradient
      let n = el, bg = null, img = false;
      while (n && n !== document.documentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none' && !/^url/.test(s.backgroundImage)) { img = true; break; } const c = parse(s.backgroundColor); if (c && c.a > 0.85) { bg = c; break; } n = n.parentElement; }
      if (img) continue; if (!bg) bg = { r: 255, g: 255, b: 255 };
      const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (ratio < 2.6) out.push(`${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 28)}" ${cs.color}/${bg.r},${bg.g},${bg.b} <${el.tagName.toLowerCase()}.${(el.className && typeof el.className === 'string' ? el.className : '').split(' ')[0]}>`);
    }
    return [...new Set(out)].slice(0, 12);
  });
  total += bad.length;
  console.log((bad.length ? '✗ ' : '✓ ') + path + (bad.length ? '\n    ' + bad.join('\n    ') : ''));
  await p.close();
}
await b.close(); console.log('low-contrast texts:', total);
