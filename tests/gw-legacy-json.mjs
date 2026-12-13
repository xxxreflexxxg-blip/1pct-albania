import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const B = 'http://localhost:3100';
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
const b = await chromium.launch(); const c = await b.newContext(); await c.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const p = await c.newPage();
let bad = 0;
await p.goto(B + '/admin/giveaways'); const ids = [...new Set((await p.content()).match(/\/admin\/giveaways\/(\d+)/g))].map((x) => x.split('/').pop());
for (const id of ids) {
  for (const path of [`/admin/giveaways/${id}`, `/admin/giveaways/${id}/live`, `/admin/giveaways/${id}?f=flagged`]) {
    const r = await p.goto(B + path); const t = await p.textContent('body');
    if (r.status() !== 200 || /Application error/.test(t)) { bad++; console.log('  ✗', path, r.status()); }
  }
  const csv = await c.request.get(B + `/admin/giveaways/${id}/export`); if (csv.status() !== 200) { bad++; console.log('  ✗ csv', id); }
}
await p.goto(B + '/giveaways'); if (/Application error/.test(await p.textContent('body'))) bad++;
console.log(bad ? `  ✗ ${bad} pages failed` : `  ✓ all ${ids.length} giveaways (admin, live, filter, CSV) open with the old broken data`);
await b.close();
