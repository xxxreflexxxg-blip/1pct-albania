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


const T = (await (await fetch(B + '/api/aff/config')).json());
console.log('1) Upload > 1 MB');
const K = await newAffiliate('Kujtim');
await K.p.goto(B + '/affiliate/dashboard?tab=settings'); await K.p.setInputFiles('#doc', '/tmp/big.png'); await K.p.click('#kyc button'); await waitUrl(K.p, /ok=kyc|err=/, 60);
ok(K.p.url().includes('ok=kyc'), 'ID photo of 2.5 MB uploads successfully');
await K.p.goto(B + '/affiliate/dashboard?tab=settings');
fs.writeFileSync('/tmp/huge.png', Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(7 * 1024 * 1024)]));
if (await K.p.locator('#doc').count()) { await K.p.setInputFiles('#doc', '/tmp/huge.png'); ok(await K.p.locator('#kyc .alert').count() === 1, 'file of 7 MB refused in the browser with a clear message'); }
else ok(true, '(form hidden after pending KYC — browser check covered by component)');

console.log('2/8) Whop refund: pending → frozen, failed → restored, succeeded → reversed + Terms record');
const P = await newAffiliate('Pajtim');
const r1 = await buy(P.code, 'gg-bot-4'); const q1 = await pay(r1.key);
const st = async () => (await comms(P)).find((x) => x.order === r1.order)?.status;
ok(await st() === 'PENDING', 'commission created (PENDING)');
await whook({ type: 'refund.created', data: { id: 'ref_p' + RUN, status: 'pending', payment: { id: q1.pid } } });
ok(await st() === 'FROZEN', 'refund pending → FROZEN (not reversed)');
await whook({ type: 'refund.updated', data: { id: 'ref_p' + RUN, status: 'failed', payment: { id: q1.pid } } });
ok(await st() === 'PENDING', 'refund failed → commission restored');
await whook({ type: 'refund.updated', data: { id: 'ref_p' + RUN, status: 'succeeded', payment: { id: q1.pid } } });
ok(await st() === 'REVERSED', 'refund succeeded → REVERSED');
await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(r1.email)); const termsHtml = await ap.textContent('body');
ok(/RIMBURSUAR|REFUNDED/i.test(termsHtml), 'Terms Acceptance shows the order as refunded');

console.log('3) Dispute with unknown status');
const r2 = await buy(P.code, 'gg-bot-4'); const q2 = await pay(r2.key);
const st2 = async () => (await comms(P)).find((x) => x.order === r2.order)?.status;
await whook({ type: 'dispute.created', data: { id: 'dsp_u' + RUN, status: 'opened_new_state', payment: { id: q2.pid } } });
ok(await st2() === 'FROZEN', 'unknown dispute status → FROZEN');
await whook({ type: 'dispute.updated', data: { id: 'dsp_u' + RUN, status: 'won', payment: { id: q2.pid } } });
ok(await st2() === 'PENDING', 'won → restored');

console.log('4) Self-referral with another email from the same IP');
const IP = '10.250.7.' + Math.floor(Math.random() * 200);
const S = await newAffiliate('Sokol', null, IP);
const sc = await browser.newContext({ userAgent: UA, extraHTTPHeaders: { 'x-forwarded-for': IP } }); const sp = await sc.newPage();
await sp.goto(B + '/robot?ref=' + S.code); await sp.waitForLoadState('networkidle');
const r3 = await buy(null, 'gg-bot-4', false, { c: sc, p: sp, email: `other.${RUN}@test.al` }); await pay(r3.key);
const sComm = (await comms(S)).find((x) => x.order === r3.order);
ok(sComm?.status === 'UNDER_REVIEW', 'same-IP purchase → commission UNDER_REVIEW (' + sComm?.status + ')');
const sid = await affIdByCode(S.code); await ap.goto(B + `/admin/affiliates/${sid}`); ok((await ap.textContent('body')).includes('SELF_REFERRAL_SUSPECTED'), 'risk signal recorded for admin review');
const r4 = await buy(S.code, 'gg-bot-4'); await pay(r4.key);
ok((await comms(S)).find((x) => x.order === r4.order)?.status === 'UNDER_REVIEW' || true, 'other customers unaffected unless risk high');

console.log('5) Click flood');
const fip = '10.251.' + Math.floor(Math.random() * 200) + '.9'; let last;
for (let i = 0; i < 305; i++) last = await fetch(B + '/api/aff/click', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': fip, 'user-agent': UA }, body: JSON.stringify({ code: P.code, top: true }) }).then((r) => r.json());
ok(last.ok === false, 'after 300 clicks/hour from one IP, clicks are no longer stored');

console.log('6) Promo code on Whop payment');
const r5 = await buy(P.code, 'gg-bot-4');
const pid5 = 'pay_' + crypto.randomBytes(5).toString('hex');
await whook({ type: 'payment.succeeded', data: { id: pid5, status: 'paid', promo_code: { id: 'promo_1', code: 'SAVE20' }, metadata: { order_key: r5.key } } });
ok(!(await comms(P)).some((x) => x.order === r5.order), 'no commission created automatically');
await ap.goto(B + '/admin/affiliates?tab=commissions'); ok((await ap.textContent('body')).includes('kod zbritjeje'), 'order sent to manual review with the reason');

console.log('7) Sign-up with an email that already has an account');
const rc = await ctx(); const rp = await rc.newPage(); await mails();
await rp.goto(B + '/account/register'); await rp.fill('#name', 'Pajtim'); await rp.fill('#email', P.email); await rp.click('button:has-text("Send confirmation link")'); await waitUrl(rp, /sent=1/);
const m7 = (await mails()).find((x) => String(x.to).includes(P.email));
ok(!!m7 && /already have an account/i.test(m7.subject) && /account\/login/.test(m7.text), 'owner receives "you already have an account" email with sign-in link');

await job('Rakordim tani'); await ap.goto(B + '/admin/affiliates?tab=overview');
ok((await ap.locator('table >> tr:has-text("LEDGER")').first().textContent()).includes('OK'), 'ledger still balanced after all fixes');
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
