import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import crypto from 'crypto';
const B = 'http://localhost:3100'; const RUN = Date.now().toString(36);
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const adminTok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'Owner', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
const rnd = () => `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const mails = () => fetch('http://localhost:3998/_mail').then((r) => r.json());
const waitUrl = async (p, re, n = 80) => { for (let i = 0; i < n; i++) { if (re.test(p.url())) { await p.waitForTimeout(300); return; } await p.waitForTimeout(250); } throw new Error('url timeout ' + re + ' at ' + p.url()); };
const browser = await chromium.launch();
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ctx = (o = {}) => browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA, extraHTTPHeaders: { 'x-forwarded-for': rnd() }, ...o });
const whook = (payload) => {
  const raw = JSON.stringify(payload), id = 'msg_' + crypto.randomBytes(6).toString('hex'), ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', Buffer.from('ws_testsecret123')).update(`${id}.${ts}.${raw}`).digest('base64');
  return fetch(B + '/api/whop/webhook', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig, 'content-type': 'application/json' }, body: raw }).then((r) => r.json());
};
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret) {
  let bits = ''; for (const ch of secret.replace(/\s/g, '')) bits += B32.indexOf(ch).toString(2).padStart(5, '0');
  const key = []; for (let i = 0; i + 8 <= bits.length; i += 8) key.push(parseInt(bits.slice(i, i + 8), 2));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', Buffer.from(key)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
await mails();

// ───────── helpers ─────────
async function newAffiliate(name, ref, ip) {
  const c = ip ? await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA, extraHTTPHeaders: { 'x-forwarded-for': ip } }) : await ctx(); const p = await c.newPage();
  if (ref) { await p.goto(B + '/?ref=' + ref); await p.waitForLoadState('networkidle'); }
  const email = `${name.toLowerCase()}.${RUN}@test.al`;
  await p.goto(B + '/affiliate/join'); await waitUrl(p, /\/account\/register/);
  await p.fill('#name', name); await p.fill('#email', email); await p.click('button:has-text("Send confirmation link")'); await waitUrl(p, /sent=1/);
  const m = (await mails()).find((x) => String(x.to).includes(email));
  const link = m.text.match(/http:\/\/localhost:3100\/account\/activate\?token=[\w-]+(&next=[^\s]+)?/)[0];
  await p.goto(link); await p.fill('#password', 'PartnerPass2026'); await p.fill('#confirm', 'PartnerPass2026'); await p.click('button:has-text("Activate account")');
  await waitUrl(p, /\/affiliate\/join/);
  await p.fill('#public_name', name); await p.check('input[name=terms]'); await p.check('input[name=marketing]'); await p.check('input[name=leaderboard]');
  await p.click('button:has-text("Join and open my dashboard")'); await waitUrl(p, /\/affiliate\/dashboard/);
  const code = (await p.textContent('.aff-h .small')).split('·')[1].trim();
  return { c, p, email, code, name };
}
let nb = 0;
async function buy(ref, robot = 'gg-bot-4', viaLink = true, existing) {
  const c = existing?.c || await ctx(); const p = existing?.p || await c.newPage();
  if (ref && viaLink) { await p.goto(B + `/robot?ref=${ref}&p=${robot}`); await p.waitForLoadState('networkidle'); } else if (!existing) await p.goto(B + '/robot');
  const email = existing?.email || `buyer.${RUN}.${++nb}@test.al`;
  const r = await p.evaluate(async (a) => (await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })).json(),
    { robot, name: 'Buyer ' + nb, email, telegram: '@buyer' + nb + RUN, method: 'WHOP', delivery: 'EMAIL', lang: 'en', terms: { accepted: true, version: '1.0' } });
  if (!r.key) throw new Error('order failed ' + JSON.stringify(r));
  return { key: r.key, order: r.order, email, c, p };
}
async function pay(key) { const pid = 'pay_' + crypto.randomBytes(6).toString('hex'); const r = await whook({ type: 'payment.succeeded', data: { id: pid, status: 'paid', metadata: { order_key: key } } }); return { pid, r }; }
async function comms(aff) {
  const t = await aff.p.evaluate(() => fetch('/affiliate/export?type=commissions').then((r) => r.text()));
  return t.replace(/^﻿/, '').trim().split('\n').slice(1).filter(Boolean).map((l) => { const c = l.split(','); return { id: c[0], order: c[1], level: Number(c[4]), rate: Number(c[5]), base: Number(c[6]), amount: Number(c[7]), status: c[9] }; });
}
const balanceOf = async (aff) => { await aff.p.goto(B + '/affiliate/dashboard?tab=wallet'); const kp = await aff.p.$$eval('.aff-kpi', (els) => Object.fromEntries(els.map((e) => [e.querySelector('.k').textContent.trim().toLowerCase(), e.querySelector('.v').textContent.trim()]))); return kp; };
const admin = await ctx(); await admin.addCookies([{ name: 'gg_session', value: adminTok, url: B }]); const ap = await admin.newPage();
async function job(name) { await ap.goto(B + '/admin/affiliates?tab=overview'); await ap.click(`button:has-text("${name}")`); await waitUrl(ap, /ok=job/); }
async function publish(mod, reason = 'Test configuration change') {
  await ap.goto(B + '/admin/affiliates?tab=settings');
  for (const [k, v] of Object.entries(mod)) { const el = ap.locator(`[name="${k}"]`).first(); if (typeof v === 'boolean') { if (v) await el.check(); else await el.uncheck(); } else await el.fill(String(v)); }
  await ap.fill('input[name=reason] >> nth=0', reason); await ap.click('button:has-text("Publiko rregullat")'); await waitUrl(ap, /ok=published|err=/);
  return ap.url();
}
async function affIdByCode(code) { await ap.goto(B + `/admin/affiliates?tab=list&q=${code}`); const href = await ap.locator('tbody a').first().getAttribute('href'); return Number(href.split('/').pop()); }



const phase = process.argv[2] || 'one';
if (phase === 'one') {
  await publish({ l2_enabled: false, l3_enabled: false, pendingDays: 0, reserveDays: 90 }, 'Test: no extra holding period');
  const W = await newAffiliate('Valon');
  const r = await buy(W.code, 'gg-bot-4'); await pay(r.key);
  await job('Liro komisionet e maturuara');
  let c = (await comms(W)).find((x) => x.order === r.order);
  ok(c.status === 'PENDING', 'right after the sale: still locked (not withdrawable) even with 0 extra holding days');
  await W.p.goto(B + '/affiliate/dashboard?tab=overview'); let txt = await W.p.textContent('#locked');
  ok(txt.includes('Waiting for installation confirmation'), 'partner sees reason: waiting for installation');
  // stafi konfirmon instalimin dhe dërgon njoftimin me shkrim → afati 72h nis tani
  await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(r.email)); await ap.locator('tbody a').first().click(); await waitUrl(ap, /\/admin\/terms\/\d+/);
  const termsUrl = ap.url();
  await ap.click('button:has-text("Konfirmo instalimin dhe aktivizimin")'); await ap.waitForTimeout(1200);
  await ap.goto(termsUrl);
  if (await ap.locator('button:has-text("Dërgo njoftimin tani")').count()) await ap.click('button:has-text("Dërgo njoftimin tani")');
  else { await ap.check('input[name=confirm]'); await ap.click('button:has-text("Regjistro njoftimin e dërguar")'); }
  await ap.waitForTimeout(1500);
  await job('Liro komisionet e maturuara');
  c = (await comms(W)).find((x) => x.order === r.order);
  ok(c.status === 'PENDING', 'after installation confirmation: still locked during the 72 hours');
  await W.p.goto(B + '/affiliate/dashboard?tab=overview'); txt = await W.p.textContent('#locked');
  const m = txt.match(/(\d{2} \w{3} \d{4}, \d{2}:\d{2}) \(Dubai\)/);
  ok(txt.includes('72-hour money-back period') && !!m, 'partner sees reason + exact unlock date: ' + (m && m[1]));
  await W.p.goto(B + '/affiliate/dashboard?tab=commissions'); ok((await W.p.textContent('tbody')).includes('72-hour money-back'), 'commission table shows the unlock date and reason');
  await W.p.goto(B + '/affiliate/dashboard?tab=withdrawals'); ok((await W.p.textContent('body')).includes('only after the customer’s 72-hour money-back period'), 'withdrawals page explains the lock');
  await W.p.screenshot({ path: '/tmp/lock-dash.png', fullPage: true });
  fs.writeFileSync('/tmp/lock-state.json', JSON.stringify({ order: r.order, email: W.email, code: W.code }));
}
if (phase === 'two') {
  const st = JSON.parse(fs.readFileSync('/tmp/lock-state.json', 'utf8'));
  const c = await browser.newContext({ userAgent: UA }); const p = await c.newPage();
  await p.goto(B + '/account/login?next=/affiliate/dashboard'); await p.fill('#email', st.email); await p.fill('#password', 'PartnerPass2026'); await p.click('button:has-text("Sign in")'); await waitUrl(p, /^http:\/\/localhost:3100\/affiliate\/dashboard/);
  const W = { c, p };
  const x = (await comms(W)).find((y) => y.order === st.order);
  ok(x.status === 'AVAILABLE', '73 hours after installation confirmation → unlocked automatically (' + x.status + ')');
  await p.goto(B + '/affiliate/dashboard?tab=overview'); ok(await p.locator('#locked').count() === 0, 'locked section disappears when nothing is locked');
  await publish({ pendingDays: 0, reserveDays: 90, l2_enabled: false, l3_enabled: false }, 'Reset after lock test');
}
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
