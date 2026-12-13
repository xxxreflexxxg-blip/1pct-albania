import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import crypto from 'crypto';
const B = 'http://localhost:3100'; const RUN = Date.now().toString(36);
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(sec));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const mails = () => fetch('http://localhost:3998/_mail').then((r) => r.json()); await mails();
const VERCEL = { 'x-forwarded-host': '1pct-albania.vercel.app', 'x-forwarded-proto': 'https' };
// porosi + pagesë (kërkesa "vjen" nga adresa vercel.app)
const email = `dom.${RUN}@test.al`;
const o = await fetch(B + '/api/orders', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.66.1.' + (Date.now() % 200), ...VERCEL }, body: JSON.stringify({ robot: 'gg-bot-10', name: 'Elvis Test', email, telegram: '@elvis' + RUN, method: 'WHOP', delivery: 'EMAIL', lang: 'en', terms: { accepted: true, version: '1.0' } }) }).then((r) => r.json());
const log = await fetch('http://localhost:3998/_log').then((r) => r.json());
const redirect = JSON.stringify(log.filter((x) => x.whop).pop());
ok(redirect.includes('https://www.oneggbot.com/pagesa?porosia='), 'Whop return link uses www.oneggbot.com');
const raw = JSON.stringify({ type: 'payment.succeeded', data: { id: 'pay_' + RUN, status: 'paid', metadata: { order_key: o.key } } }), id = 'msg_' + RUN, ts = String(Math.floor(Date.now() / 1000));
const sig = crypto.createHmac('sha256', Buffer.from('ws_testsecret123')).update(`${id}.${ts}.${raw}`).digest('base64');
await fetch(B + '/api/whop/webhook', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig, 'content-type': 'application/json' }, body: raw });
let m = await mails();
const act = m.find((x) => String(x.to).includes(email));
ok(act && act.text.includes('https://www.oneggbot.com/account/activate?token=') && !act.text.includes('vercel.app'), 'account activation email uses www.oneggbot.com');
// stafi hap panelin nga vercel.app dhe dërgon njoftimin e instalimit
const b = await chromium.launch(); const c = await b.newContext({ extraHTTPHeaders: VERCEL }); await c.addCookies([{ name: 'gg_session', value: tok, url: B }]); const p = await c.newPage();
await p.goto(B + '/admin/terms?q=' + encodeURIComponent(email)); await p.locator('tbody a').first().click(); await p.waitForURL(/\/admin\/terms\/\d+/);
const url = p.url();
const c2 = await b.newContext(); await c2.addCookies([{ name: 'gg_session', value: tok, url: B }]); const p2 = await c2.newPage(); await p2.goto(url);
await p2.click('button:has-text("Konfirmo instalimin dhe aktivizimin")'); await p2.waitForTimeout(1200); await p.goto(url); await p2.goto(url);
ok(!(await p.textContent('body')).includes('vercel.app'), 'message preview in the panel shows the official domain');
console.log('    buttons:', (await p.locator('main button').allTextContents()).join(' | '), '| url', p.url());
if (await p2.locator('button:has-text("Dërgo njoftimin tani")').count()) { await p2.click('button:has-text("Dërgo njoftimin tani")'); await p2.waitForTimeout(1500); }
m = await mails();
const n = m.find((x) => String(x.to).includes(email) && /is ready/.test(x.subject || ''));
console.log('    subject:', n?.subject); console.log('    link:', (n?.text.match(/Terms: (\S+)/) || [])[1]);
ok(n && n.text.includes('Terms: https://www.oneggbot.com/terms-of-service') && !n.text.includes('vercel.app'), 'installation email links to https://www.oneggbot.com/terms-of-service');
ok(n && n.subject.startsWith('Your GG BOT 10 is ready') && !n.subject.includes('GG BOT GG BOT'), 'subject no longer repeats "GG BOT"');
await b.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
