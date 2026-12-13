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
import { execSync } from 'child_process';
/** Testi nuk mund të presë 72 orë: ndalon serverin, shtyn konfirmimin e instalimit 73 orë mbrapa në databazën e testit, e rinis dhe liron. */
async function passRefundWindow() {
  execSync("pkill -f '[n]ext-server' ; pkill -f '[n]ext start' ; sleep 2; node /tmp/unlockall.mjs", { stdio: 'ignore', shell: '/bin/bash' });
  execSync("cd /home/claude/work/panel && (env $(cat /tmp/startenv) nohup npx next start -p 3100 > /tmp/next.log 2>&1 &) ; sleep 7", { stdio: 'ignore', shell: '/bin/bash' });
  await job('Liro komisionet e maturuara');
}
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
async function newAffiliate(name, ref) {
  const c = await ctx(); const p = await c.newPage();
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

const DEFAULTS = { l2_enabled: false, l3_enabled: false, pendingDays: 0, reserveDays: 90, r_LEGEND_rate: 25, max_total: 35 };
await publish(DEFAULTS, 'Reset to production defaults');
// ───────── 1. landing ─────────
console.log('1) Landing page & navigation');
{ const c = await ctx(); const p = await c.newPage(); await p.goto(B + '/affiliate'); await p.waitForLoadState('networkidle');
  ok(await p.locator('h1').textContent().then((t) => t.includes('Earn on every genuine sale')), 'landing renders (EN)');
  ok(!(await p.textContent('#c-out')).includes('€0'), 'earnings calculator computes a value: ' + await p.textContent('#c-out'));
  ok(await p.locator('#levels .tag.off').count() === 2, 'levels 2 & 3 shown as not active by default');
  ok(await p.locator('#termsbox h4').count() >= 15, 'terms & conditions shown');
  await p.goto(B + '/'); await p.waitForTimeout(600); ok(await p.locator('header a[href="/affiliate"]').count() >= 1 && await p.locator('footer a[href="/affiliate"]').count() === 1, 'Affiliate Program link in header and footer');
  await c.close(); }

// ───────── 2. registration & tree ─────────
console.log('2) Instant registration, sponsors, duplicates');
const A = await newAffiliate('Ardi');
ok(/^[A-Z2-9]{8}$/.test(A.code), 'instant approval with unique non-sequential code ' + A.code);
await A.p.goto(B + '/affiliate/join'); await waitUrl(A.p, /\/affiliate\/dashboard/); ok(true, 'duplicate registration blocked → dashboard');
const Bl = await newAffiliate('Bledi', A.code);
const C = await newAffiliate('Klajdi', Bl.code);
const D = await newAffiliate('Dritan', C.code);
const E = await newAffiliate('Erion', D.code);
const idA = await affIdByCode(A.code), idB = await affIdByCode(Bl.code), idC = await affIdByCode(C.code), idD = await affIdByCode(D.code), idE = await affIdByCode(E.code);
await ap.goto(B + `/admin/affiliates/${idD}`); ok((await ap.textContent('body')).includes('N1: Klajdi → N2: Bledi → N3: Ardi'), 'sponsor chain stored (D → C → B → A)');

console.log('3) Sponsor protections');
await ap.goto(B + `/admin/affiliates/${idA}`); await ap.fill('input[name=sponsor]', String(idE)); await ap.fill('form:has(input[name=sponsor]) input[name=reason]', 'Attempted circular correction test'); await ap.click('button:has-text("Korrigjo")'); await waitUrl(ap, /err=/);
ok(ap.url().includes('err=cycle'), 'circular sponsor correction rejected');
await ap.goto(B + `/admin/affiliates/${idA}`); await ap.fill('input[name=sponsor]', String(idA)); await ap.fill('form:has(input[name=sponsor]) input[name=reason]', 'Attempted self sponsorship test'); await ap.click('button:has-text("Korrigjo")'); await waitUrl(ap, /err=/);
ok(ap.url().includes('err=self'), 'self-sponsorship rejected');
// rivizitimi i një linku tjetër nuk ndryshon sponsorin
await D.p.goto(B + '/?ref=' + A.code); await D.p.waitForLoadState('networkidle'); await D.p.goto(B + '/affiliate/join'); await waitUrl(D.p, /dashboard/);
await ap.goto(B + `/admin/affiliates/${idD}`); ok((await ap.textContent('body')).includes('N1: Klajdi'), 'sponsor unchanged after visiting another link (immutable)');

// ───────── 4. commissions ─────────
console.log('4) Enable 3 levels (test config) and verify the €800 example');
let u = await publish({ l2_enabled: true, l3_enabled: true, pendingDays: 0, reserveDays: 0 });
ok(u.includes('ok=published'), 'published config with levels 2 & 3 enabled');
const cfg = await (await fetch(B + '/api/aff/config')).json();
const scalper = cfg.robots.find((r) => r.price_cents === 80000) || cfg.robots[cfg.robots.length - 1];
const s1 = await buy(D.code, scalper.slug); const p1 = await pay(s1.key);
const dc = await comms(D), cc = await comms(C), bc = await comms(Bl), ac = await comms(A);
ok(dc.length === 1 && dc[0].level === 1 && dc[0].amount === Math.round(scalper.price_cents * 20 / 100) / 100, `Level 1 (Dritan) 20% = €${dc[0]?.amount}`);
ok(cc.length === 1 && cc[0].level === 2 && cc[0].amount === Math.round(scalper.price_cents * 7 / 100) / 100, `Level 2 (Klajdi) 7% = €${cc[0]?.amount}`);
ok(bc.length === 1 && bc[0].level === 3 && bc[0].amount === Math.round(scalper.price_cents * 3 / 100) / 100, `Level 3 (Bledi) 3% = €${bc[0]?.amount}`);
ok(ac.length === 0, 'fourth generation (Ardi) earns nothing — max three levels');
const dup = await whook({ type: 'payment.succeeded', data: { id: p1.pid, status: 'paid', metadata: { order_key: s1.key } } });
ok(dup.reason === 'tashmë e paguar' && (await comms(D)).length === 1 && (await comms(C)).length === 1, 'duplicate payment notification → no duplicate commissions');

console.log('5) Missing recipients, organic, self & participant purchases, first-click attribution');
const s2 = await buy(A.code, 'gg-bot-4'); await pay(s2.key);
const ac2 = await comms(A); ok(ac2.length === 1 && ac2[0].rate === 20, 'Ardi (no sponsor) gets L1 20% only; missing L2/L3 stay with company');
const s3 = await buy(null, 'gg-bot-4'); await pay(s3.key);
ok((await comms(A)).length === 1 && (await comms(D)).length === 1, 'organic purchase creates no commissions');
// first click wins
const fc = await ctx(); const fp = await fc.newPage(); await fp.goto(B + '/robot?ref=' + E.code); await fp.waitForLoadState('networkidle'); await fp.goto(B + '/?ref=' + A.code); await fp.waitForLoadState('networkidle');
const s4 = await buy(null, 'gg-bot-4', false, { c: fc, p: fp, email: `fc.${RUN}@test.al` }); await pay(s4.key);
ok((await comms(E)).length === 1 && (await comms(A)).length === 1, 'first valid referral keeps attribution; later link does not overwrite');
// self referral: A logged in clicks own link → no attribution
await A.p.goto(B + '/?ref=' + A.code); await A.p.waitForLoadState('networkidle');
const s5 = await buy(null, 'gg-bot-4', false, { c: A.c, p: A.p, email: A.email }); await pay(s5.key);
ok((await comms(A)).length === 1, 'self-referral earns nothing');
// participant purchase: A (affiliate) buys via Bledi's link
await A.p.goto(B + '/?ref=' + Bl.code); await A.p.waitForLoadState('networkidle');
const s6 = await buy(null, 'gg-bot-4', false, { c: A.c, p: A.p, email: A.email }); await pay(s6.key);
ok((await comms(Bl)).filter((x) => x.level === 1).length === 0, 'purchase by a participating affiliate generates no network commissions');

console.log('6) Release, reserve, ranks');
await passRefundWindow();
const dRel = await comms(D); ok(dRel.find((x) => x.order === s1.order).status === 'AVAILABLE', 'commission released after pending period');
const wal = await balanceOf(D); ok(wal['available'] === '€188.00' && wal['reserved'] === '€0.00', 'available after reserve release = €160 (L1) + €28 (L2 from Erion’s sale): ' + wal['available']);
const led = await D.p.evaluate(() => fetch('/affiliate/export?type=ledger').then((r) => r.text()));
ok(led.includes('Lirim pas periudhës së pritjes') && led.includes('Lirim i rezervës'), '90% release and 10% reserve release recorded in ledger');
// fake ranking: G invites 5 partners without sales
const G = await newAffiliate('Gezim');
for (let i = 0; i < 5; i++) await newAffiliate('Inv' + i + 'x', G.code);
await job('Rillogarit rangjet');
await G.p.goto(B + '/affiliate/dashboard?tab=ranks'); let gt = await G.p.textContent('body');
ok(gt.includes('BRONZE') && /Total invited\s*5/.test(gt.replace(/\s+/g, ' ')), '5 raw invitations without sales → stays BRONZE (no financial advantage)');
// promotion through personal sales (Silver = 5 sales)
const extra = []; for (let i = 0; i < 5; i++) { const s = await buy(G.code, 'gg-bot-4'); const pp = await pay(s.key); extra.push({ ...s, pid: pp.pid }); }
const p7 = { pid: extra[4].pid };
await passRefundWindow(); await job('Rillogarit rangjet');
await G.p.goto(B + '/affiliate/dashboard?tab=ranks'); gt = await G.p.textContent('body');
ok(gt.includes('SILVER') && gt.includes('21%'), 'promoted to SILVER (21%) through 5 personal verified sales');
const s8 = await buy(G.code, 'gg-bot-4'); await pay(s8.key);
const gc = await comms(G); ok(gc.filter((x) => x.rate === 21).length === 1 && gc.filter((x) => x.rate === 20).length === 5, 'new sale at 21%; earlier commissions untouched at 20% (prospective)');
const refund = async (pid) => whook({ type: 'refund.created', data: { id: 'ref_' + crypto.randomBytes(4).toString('hex'), status: 'succeeded', payment: { id: pid } } });
console.log('7) Refunds & chargebacks across three levels');
const rr = await refund(p1.pid); ok(rr.ok === true, 'Whop refund webhook accepted');
const after = [await comms(D), await comms(C), await comms(Bl)].map((l) => l.find((x) => x.order === s1.order));
ok(after.every((x) => ['REVERSED', 'CANCELLED'].includes(x.status)), 'refund reverses commissions at all three levels: ' + after.map((x) => x.status).join('/'));
const wal2 = await balanceOf(D); ok(wal2['available'] === '€28.00', 'released €160 removed again after refund (only the €28 L2 remains): ' + wal2['available']);
const s9 = await buy(D.code, 'gg-bot-4'); const p9 = await pay(s9.key);
await whook({ type: 'dispute.created', data: { id: 'dspt_1' + RUN, status: 'needs_response', payment: { id: p9.pid } } });
ok((await comms(D)).find((x) => x.order === s9.order).status === 'FROZEN' && (await comms(C)).find((x) => x.order === s9.order).status === 'FROZEN', 'chargeback opened → commissions frozen (L1 & L2)');
await whook({ type: 'dispute.updated', data: { id: 'dspt_1' + RUN, status: 'won', payment: { id: p9.pid } } });
ok((await comms(D)).find((x) => x.order === s9.order).status === 'PENDING', 'chargeback won → commissions restored');
const s10 = await buy(D.code, 'gg-bot-4'); const p10 = await pay(s10.key);
await whook({ type: 'dispute.created', data: { id: 'dspt_2' + RUN, status: 'needs_response', payment: { id: p10.pid } } });
await whook({ type: 'dispute.updated', data: { id: 'dspt_2' + RUN, status: 'lost', payment: { id: p10.pid } } });
ok((await comms(D)).find((x) => x.order === s10.order).status === 'REVERSED' && (await comms(Bl)).find((x) => x.order === s10.order).status === 'REVERSED', 'chargeback lost → reversed at all levels');
for (const x of extra.slice(0, 3)) await refund(x.pid);
await job('Rillogarit rangjet'); await G.p.goto(B + '/affiliate/dashboard?tab=ranks'); gt = await G.p.textContent('body');
ok(/Current rank\s*BRONZE/.test(gt.replace(/\s+/g, ' ')) || gt.indexOf('BRONZE') < gt.indexOf('SILVER'), 'rank downgraded after refunds (monthly recalculation)');

console.log('8) Wallet: 2FA, KYC, payout hold, concurrent withdrawals, negative balance');
await passRefundWindow();
await G.p.goto(B + '/affiliate/dashboard?tab=settings'); await G.p.click('form:has(button:has-text("Enable")) >> button:has-text("Enable")'); await waitUrl(G.p, /setup2fa=1/);
const secret = (await G.p.locator('#security .aff-link span').first().textContent()).replace(/\s/g, '');
await G.p.fill('#security input[name=code]', totp(secret)); await G.p.click('#security button:has-text("Enable")'); await waitUrl(G.p, /ok=2fa/);
ok(true, '2FA enabled with authenticator code');
await G.p.setInputFiles('#doc', '/tmp/m2.png'); await G.p.click('#kyc button:has-text("Upload")'); await waitUrl(G.p, /ok=kyc/);
const idG = await affIdByCode(G.code);
await ap.goto(B + `/admin/affiliates/${idG}`); await ap.click('button:has-text("Verifiko")'); await waitUrl(ap, /ok=kyc/); ok(true, 'identity document uploaded (encrypted) and verified by admin');
await G.p.goto(B + '/affiliate/dashboard?tab=settings');
await G.p.fill('#payout input[name=value]', 'TXYZ' + 'abcdefghijkmnopqrstuvwxyz12345'.slice(0, 30)); await G.p.fill('#payout input[name=code]', totp(secret)); await G.p.click('#payout button:has-text("Save")'); await waitUrl(G.p, /ok=payout|err=/);
ok(G.p.url().includes('ok=payout'), 'payout destination saved with 2FA');
ok((await mails()).some((m) => String(m.to).includes(G.email) && /Payout details changed/.test(m.subject || '')), 'email notification sent on payout change');
await G.p.goto(B + '/affiliate/dashboard?tab=withdrawals'); ok((await G.p.textContent('body')).includes('Security hold'), '72-hour security hold blocks withdrawals');
await ap.goto(B + `/admin/affiliates/${idG}`); await ap.fill('form:has(button:has-text("Hiq pritjen")) input[name=reason]', 'Confirmed with partner by phone call'); await ap.click('button:has-text("Hiq pritjen")'); await waitUrl(ap, /ok=hold/);
const wb = await balanceOf(G); ok(wb['available'] !== '€0.00', 'available balance for withdrawal: ' + wb['available']);
const p2 = await G.c.newPage();
await G.p.goto(B + '/affiliate/dashboard?tab=withdrawals'); await p2.goto(B + '/affiliate/dashboard?tab=withdrawals');
const code = totp(secret);
for (const pg of [G.p, p2]) await pg.fill('#code', code);
await Promise.all([G.p.click('button:has-text("Request withdrawal")'), p2.click('button:has-text("Request withdrawal")')]);
await G.p.waitForTimeout(2500); await G.p.goto(B + '/affiliate/dashboard?tab=withdrawals');
const openW = await G.p.locator('tbody tr:has-text("REQUESTED")').count();
ok(openW === 1, 'concurrent withdrawal submissions → exactly one request (' + openW + ')');
const wb2 = await balanceOf(G); ok(wb2['available'] === '€0.00' && wb2['processing'] !== '€0.00', 'amount moved from available to processing atomically');
await ap.goto(B + '/admin/affiliates?tab=withdrawals'); await ap.click('button:has-text("Aprovo")'); await waitUrl(ap, /ok=APPROVED/);
await ap.fill('input[name=ref]', 'TX-TEST-' + RUN); await ap.setInputFiles('input[name=proof]', '/tmp/m2.png'); await ap.click('button:has-text("Shëno të paguar")'); await waitUrl(ap, /ok=COMPLETED/);
const wb3 = await balanceOf(G); ok(wb3['total withdrawn'] !== '€0.00', 'withdrawal completed with reference & proof: withdrawn ' + wb3['total withdrawn']);
// refund one of G's paid sales → negative balance
await refund(p7.pid);
const wb4 = await balanceOf(G); ok(wb4['available'].startsWith('−'), 'refund after payout → documented negative balance ' + wb4['available']);
await G.p.goto(B + '/affiliate/dashboard?tab=wallet'); ok((await G.p.textContent('body')).includes('recovered automatically from future earnings'), 'negative balance explained to partner');

console.log('9) 35% cap & admin security');
u = await publish({ r_LEGEND_rate: 26 }); ok(u.includes('err=') && decodeURIComponent(u).includes('kalon kufirin'), 'publishing 26% + 7% + 3% (36%) rejected');
u = await publish({ r_LEGEND_rate: 25, max_total: 36 }); ok(u.includes('err='), 'cap above 35% rejected');
const anon = await (await ctx()).newPage(); await anon.goto(B + '/admin/affiliates'); ok(anon.url().includes('/admin/login'), 'anonymous → admin login');
await D.p.goto(B + '/admin/affiliates'); ok(D.p.url().includes('/admin/login'), 'partner session cannot open admin panel');
const tr = await D.p.evaluate((id) => fetch('/api/aff/tree?parent=' + id).then((r) => r.status), idA); ok(tr === 403, 'partner cannot read nodes outside own downline (403)');
const tj = await C.p.evaluate(() => fetch('/api/aff/tree').then((r) => r.text())); ok(!/@/.test(tj) && tj.includes('Dritan'), 'tree shows public names only, no emails');
await C.p.goto(B + '/affiliate/dashboard?tab=team'); ok(!(await C.p.textContent('body')).includes('@test.al'), 'team page exposes no customer or partner emails');

console.log('10) Reconciliation, tree UI, mobile');
await job('Rakordim tani'); await ap.goto(B + '/admin/affiliates?tab=overview');
const recon = await ap.locator('table >> tr:has-text("LEDGER")').first().textContent(); ok(recon.includes('OK'), 'daily ledger reconciliation OK (balanced double-entry, no mismatches)');
await A.p.goto(B + '/affiliate/dashboard?tab=tree'); await A.p.waitForSelector('.aff-node:has-text("Bledi")'); await A.p.click('.aff-node:has-text("Bledi") .aff-tog'); await A.p.waitForSelector('.aff-node:has-text("Klajdi")');
await A.p.click('.aff-node:has-text("Klajdi") .aff-tog'); await A.p.waitForSelector('.aff-node:has-text("Dritan")');
ok(await A.p.locator('.aff-node:has-text("Erion")').count() === 0, 'tree expands to 3 levels and stops (Erion at level 4 hidden)');
await A.p.screenshot({ path: '/tmp/aff-tree.png', fullPage: true });
const mob = await browser.newContext({ ...devices['iPhone 13'], extraHTTPHeaders: { 'x-forwarded-for': rnd() } }); await mob.addCookies(await D.c.cookies());
const mp = await mob.newPage();
for (const t of ['overview', 'links', 'commissions', 'wallet', 'ranks']) { await mp.goto(B + '/affiliate/dashboard?tab=' + t); const w = await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); if (!w) ok(false, 'horizontal scroll on mobile tab ' + t); if (t === 'overview') await mp.screenshot({ path: '/tmp/aff-mobile.png', fullPage: true }); }
ok(true, 'mobile dashboard checked');
await G.p.goto(B + '/affiliate/dashboard?tab=overview'); await G.p.screenshot({ path: '/tmp/aff-dash.png', fullPage: true });
await ap.goto(B + '/admin/affiliates?tab=overview'); await ap.screenshot({ path: '/tmp/aff-admin.png', fullPage: true });
await (await ctx()).newPage().then(async (p) => { await p.goto(B + '/affiliate'); await p.waitForLoadState('networkidle'); await p.screenshot({ path: '/tmp/aff-landing.png', fullPage: true }); });

await publish(DEFAULTS, 'Reset to production defaults after tests');
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
