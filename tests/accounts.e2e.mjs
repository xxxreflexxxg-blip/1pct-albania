import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import crypto from 'crypto';
const B = 'http://localhost:3100'; const RUN = Date.now().toString(36);
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(()=>import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const adminTok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'Owner', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(sec));
const rnd = () => '10.7.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const order = (body, extra = {}) => fetch(B + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': rnd(), ...extra }, body: JSON.stringify({ terms: { accepted: true, version: '1.0' }, method: 'WHOP', robot: 'gg-bot-4', lang: 'en', ...body }) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const whook = (payload) => {
  const raw = JSON.stringify(payload), id = 'msg_' + crypto.randomBytes(6).toString('hex'), ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', Buffer.from('ws_testsecret123')).update(`${id}.${ts}.${raw}`).digest('base64');
  const send = () => fetch(B + '/api/whop/webhook', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig, 'content-type': 'application/json' }, body: raw }).then((r) => r.json());
  return { send };
};
const pay = (key, type = 'payment.succeeded') => whook({ type, data: { id: 'pay_' + crypto.randomBytes(5).toString('hex'), status: type === 'payment.failed' ? 'failed' : 'paid', metadata: { order_key: key } } });
const mails = () => fetch('http://localhost:3998/_mail').then((r) => r.json());
const status = (k) => fetch(B + '/api/orders/status?key=' + k).then((r) => r.json());
const linkFrom = (t) => (t.match(/http:\/\/localhost:3100\/account\/[a-z]+\?token=[A-Za-z0-9_-]+/) || [])[0];
const tgHook = async (text, chat) => {
  const h = crypto.createHash('sha256').update('gg-tg:123:abc:' + sec).digest('hex').slice(0, 48);
  return fetch(B + '/api/telegram/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': h }, body: JSON.stringify({ update_id: Date.now(), message: { message_id: 1, chat: { id: chat, type: 'private' }, from: { id: chat, username: 'tguser' + chat, first_name: 'T' }, text } }) }).then((r) => r.status);
};
const waitUrl = async (p, re) => { for (let i = 0; i < 60; i++) { if (re.test(p.url())) { await p.waitForTimeout(400); return; } await p.waitForTimeout(250); } throw new Error('url timeout ' + re + ' at ' + p.url()); };
await mails();
const browser = await chromium.launch();
const ctx = (o = {}) => browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': rnd() }, ...o });

console.log('1) Guest purchase → automatic account (email delivery)');
const A = `ana.${RUN}@test.al`;
const o1 = await order({ name: 'Ana Test', email: A, telegram: '@ana' + RUN, delivery: 'EMAIL' });
ok(o1.status < 300 && o1.account && !o1.account.signedIn, 'order created as guest ' + o1.order);
ok((await mails()).length === 0, 'nothing sent before payment');
const w1 = pay(o1.key); const r1 = await w1.send(); const r1b = await w1.send();
ok(r1.ok !== false && r1b.duplicate, 'webhook ok + duplicate ignored');
await pay(o1.key).send(); // a second, different event for the same order
let m = await mails();
const act = m.filter((x) => x.kind === 'email' && x.to?.includes?.(A) || x.to === A);
ok(act.length === 1, 'exactly one activation email (got ' + act.length + ')');
ok(!/password\s*:/i.test(act[0]?.text || ''), 'email contains no password');
const actLink = linkFrom(act[0]?.text || '');
ok(!!actLink && actLink.includes('/account/activate?token='), 'time-limited activation link present');
const st1 = await status(o1.key);
ok(st1.paid && st1.account?.state === 'LINKED', 'status: paid + linked');

console.log('2) Activation (set password)');
const c1 = await ctx(); const p1 = await c1.newPage();
await p1.goto(actLink);
ok(await p1.locator('input[readonly]').inputValue() === A, 'activation shows read-only email');
await p1.fill('#password', 'short'); await p1.fill('#confirm', 'short'); await p1.locator('#password').evaluate((e) => e.removeAttribute('minlength')); await p1.locator('#confirm').evaluate((e) => e.removeAttribute('minlength'));
await p1.click('button:has-text("Activate account")'); await waitUrl(p1, /err=short/);
ok(await p1.locator('text=at least 10 characters').count() > 0, 'weak password rejected server-side');
await p1.fill('#password', 'GoldRobot2026'); await p1.fill('#confirm', 'GoldRobot2026');
await p1.click('button:has-text("Activate account")'); await waitUrl(p1, /\/account\?welcome=1/);
ok(await p1.locator('text=Your account is active').count() === 1, 'activated and signed in');
ok(await p1.locator('.acc-bot').count() === 1, 'robot shown under access');
ok(await p1.locator('#em').inputValue() === A && await p1.locator('#em').getAttribute('readonly') !== null, 'email read-only in profile');
await p1.screenshot({ path: '/tmp/acc-dash.png', fullPage: true });
const p1b = await (await ctx()).newPage(); await p1b.goto(actLink);
ok(await p1b.locator('text=Link expired').count() === 1, 'activation link is single-use');

console.log('3) Existing email as guest → blocked, exact message');
const o2 = await order({ name: 'Someone', email: A.toUpperCase(), telegram: '@x' + RUN });
ok(o2.status === 409 && o2.code === 'ACCOUNT_EXISTS', '409 ACCOUNT_EXISTS');
ok(o2.error === 'An account with this email address already exists. Please sign in to continue with your purchase.', 'exact message');

console.log('4) Checkout UI: redirect to login, keep draft, signed-in purchase');
const c4 = await ctx(); const p4 = await c4.newPage();
await p4.goto(B + '/pagesa'); await p4.waitForTimeout(800);
await p4.fill('#f-name', 'Ana Test'); await p4.fill('#f-email', A); await p4.fill('#f-tg', '@ana' + RUN);
ok(await p4.locator('text=Account instructions').count() === 1, 'delivery choice visible (email + telegram)');
await p4.locator('.tos-cb').check(); await p4.click('button:has-text("Continue to payment")');
await p4.waitForTimeout(600);
ok(await p4.locator('text=An account with this email address already exists').count() === 1, 'message shown on checkout');
await waitUrl(p4, /\/account\/login/);
ok(p4.url().includes('notice=exists') && await p4.locator('#email').inputValue() === A, 'login page with notice + email prefilled');
await p4.fill('#password', 'GoldRobot2026'); await p4.click('button:has-text("Sign in")');
await waitUrl(p4, /\/pagesa/); await p4.waitForTimeout(1200);
ok(await p4.locator('#f-name').inputValue() === 'Ana Test' && await p4.locator('#f-tg').inputValue() === '@ana' + RUN, 'draft restored');
ok(await p4.locator('#f-email').getAttribute('readonly') !== null, 'email locked when signed in');
ok(!(await p4.locator('.tos-cb').isChecked()), 'terms must be re-accepted');
ok(await p4.locator('text=Account instructions').count() === 0, 'no delivery choice when signed in');
await p4.locator('.tos-cb').check(); await p4.click('button:has-text("Continue to payment")'); await p4.waitForTimeout(1500);
const key4 = (await (await fetch('http://localhost:3998/_log')).json()).filter((x) => x.whop).pop()?.whop?.metadata?.order_key;
ok(!!key4, 'signed-in order created ' + key4);
const st4 = await status(key4); globalThis.key4n = st4.order.replace(/\D/g, ''); ok(st4.account?.state === 'LINKED', 'linked to account at creation');
await pay(key4, 'payment.failed').send();
await p4.goto(B + '/account'); ok(await p4.locator('.acc-tx .b:has-text("Failed")').count() === 1, 'failed payment shows as Failed');
await pay(key4).send(); await mails();
await p4.goto(B + '/account'); ok(await p4.locator('.acc-bot').count() === 2, 'second robot after payment, no new account/email');
ok(await p4.locator('.acc-tx tbody tr').count() === 2, 'two transactions, newest first');

console.log('5) Same-email purchase paid after account exists → NEEDS_LOGIN, never auto-linked');
const Bm = `ben.${RUN}@test.al`;
const o5a = await order({ name: 'Ben', email: Bm, telegram: '@ben' + RUN, delivery: 'EMAIL' });
const o5b = await order({ name: 'Ben', email: Bm, telegram: '@ben' + RUN, delivery: 'EMAIL' }); // created before the account existed
await pay(o5a.key).send(); await pay(o5b.key).send();
const st5 = await status(o5b.key);
ok(st5.paid && st5.account?.state === 'NEEDS_LOGIN', 'second paid order waits for login');
m = await mails(); ok(m.filter((x) => x.kind === 'email').length === 1, 'only one activation email');
const c5 = await ctx(); const p5 = await c5.newPage(); await p5.goto(linkFrom(m[0].text));
await p5.fill('#password', 'BenPassword99'); await p5.fill('#confirm', 'BenPassword99'); await p5.click('button:has-text("Activate account")');
await waitUrl(p5, /welcome/);
ok(await p5.locator('.acc-bot').count() === 2, 'after email-verified activation both purchases are in the account');

console.log('6) Telegram delivery via bot');
const Cm = `cara.${RUN}@test.al`; const chat = 900000 + Math.floor(Math.random() * 9999);
const o6 = await order({ name: 'Cara', email: Cm, telegram: '@cara' + RUN, delivery: 'TELEGRAM' });
ok(o6.account?.botUrl?.startsWith('https://t.me/ggtestbot?start='), 'bot deep link returned');
await pay(o6.key).send();
m = await mails(); ok(m.length === 0 || !m.some((x) => x.kind === 'email' && String(x.to).includes(Cm)), 'no email sent for Telegram choice');
await tgHook('/start ' + o6.key, chat);
m = await mails(); const tgm = m.find((x) => x.kind === 'tg' && x.chat_id === String(chat) && /account\/activate\?token=/.test(x.text));
ok(!!tgm, 'activation link delivered in the customer\'s bot chat');
const c6 = await ctx(); const p6 = await c6.newPage(); await p6.goto(linkFrom(tgm.text));
await p6.fill('#password', 'CaraPassw0rd!'); await p6.fill('#confirm', 'CaraPassw0rd!'); await p6.click('button:has-text("Activate account")'); await waitUrl(p6, /welcome/);
ok(await p6.locator('.acc-bot').count() === 1, 'telegram customer activated with purchase');
ok(await p6.locator('button:has-text("Verify my email")').count() === 1, 'email not marked verified via Telegram (verify offered)');
await p6.click('button:has-text("Reconnect Telegram"), button:has-text("Connect Telegram")').catch(() => {});

console.log('7) Isolation & security');
const n5 = st5.order.replace(/\D/g, '');
const r7 = await p1.goto(B + '/account/transactions/' + n5); ok(r7.status() === 404, "Ana cannot open Ben's transaction (404)");
const own = await p5.goto(B + '/account/transactions/' + n5); ok(own.status() === 200, 'Ben can open his own');
const r7b = await (await (await ctx()).newPage()).goto(B + '/account'); ok(r7b.url().includes('/account/login'), 'anonymous → login');
const cookies = await c1.cookies(); const custTok = cookies.find((c) => c.name === 'gg_customer').value;
const adm = await fetch(B + '/admin', { headers: { cookie: 'gg_session=' + custTok }, redirect: 'manual' }); ok(adm.status === 307 || adm.status === 302, 'customer token rejected by admin');
const acc = await fetch(B + '/api/account/me', { headers: { cookie: 'gg_customer=' + adminTok } }).then((r) => r.json()); ok(acc.signedIn === false, 'admin token rejected by account');
const evil = await (await ctx()).newPage(); await evil.goto(B + '/account/login?next=//evil.com'); await evil.fill('#email', A); await evil.fill('#password', 'GoldRobot2026'); await evil.click('button:has-text("Sign in")'); await evil.waitForLoadState();
ok(new URL(evil.url()).host === 'localhost:3100', 'open redirect blocked');
const fp = await (await ctx()).newPage(); await fp.goto(B + '/account/forgot'); await fp.fill('#email', 'nobody.' + RUN + '@x.al'); await fp.click('button:has-text("Send link")'); const g1 = await fp.locator('.ok').textContent();
await fp.goto(B + '/account/forgot'); await fp.fill('#email', A); await fp.click('button:has-text("Send link")'); const g2 = await fp.locator('.ok').textContent();
ok(g1 === g2, 'forgot form gives same answer for unknown/known emails');
m = await mails(); const rl = m.find((x) => x.kind === 'email' && String(x.to).includes(A) && /reset\?token=/.test(x.text)); ok(!!rl, 'reset link emailed');
await fp.goto(linkFrom(rl.text)); await fp.fill('#password', 'NewGold2027x'); await fp.fill('#confirm', 'NewGold2027x'); await fp.click('button:has-text("Save new password")'); await waitUrl(fp, /msg=pw/);
await p1.goto(B + '/account'); ok(p1.url().includes('/account/login'), 'old sessions signed out after reset');
const lock = await (await ctx({ extraHTTPHeaders: { 'x-forwarded-for': '10.99.1.' + Math.floor(Math.random() * 200) } })).newPage();
for (let i = 0; i < 6; i++) { await lock.goto(B + '/account/login'); await lock.fill('#email', Cm); await lock.fill('#password', 'wrong' + i); await lock.click('button:has-text("Sign in")'); await waitUrl(lock, /err=/); }
ok(await lock.locator('text=Too many failed attempts').count() === 1, 'login lockout after repeated failures');

console.log('8) Password change in dashboard');
await p5.goto(B + '/account#security'); await p5.fill('#current', 'BenPassword99'); await p5.fill('#password', 'BenPassword2027'); await p5.fill('#confirm', 'BenPassword2027'); await p5.click('button:has-text("Change password")');
await waitUrl(p5, /msg=pw/); ok(await p5.locator('text=Your password was updated').count() === 1, 'password changed, still signed in on this device');

console.log('9) Admin: refund shows in history, email correction audited, activation guard');
const admCtx = await ctx(); await admCtx.addCookies([{ name: 'gg_session', value: adminTok, url: B }]); const ap = await admCtx.newPage();
await ap.goto(B + '/admin/customers'); ok(await ap.locator(`text=${Bm}`).count() === 1, 'customer listed in admin');
await ap.locator('tr', { hasText: Bm }).locator('a').first().click(); await waitUrl(ap, /customers\/\d+/);
ok(await ap.locator('.tbl tbody tr').count() === 2, 'admin sees the account’s orders');
await ap.fill('#ne', `ben.fixed.${RUN}@test.al`); await ap.fill('#rs', 'Typo confirmed by phone'); await ap.check('input[name=confirm]'); await ap.click('button:has-text("Korrigjo email-in")');
await waitUrl(ap, /ok=email/); ok(await ap.locator(`text=ben.fixed.${RUN}@test.al`).count() >= 1, 'owner corrected email (logged)');
await p5.goto(B + '/account'); ok(p5.url().includes('/login'), 'customer signed out after email correction');

// refund visible to the customer
await ap.goto(B + '/admin/customers'); await ap.locator('tr', { hasText: A }).locator('a').first().click(); await waitUrl(ap, /customers\/\d+/);
await ap.locator('a', { hasText: o1.order.replace('GG-', '#GG-') }).click(); await waitUrl(ap, /orders\/\d+/);
await ap.selectOption('#ps', 'REFUNDED'); await ap.locator('form:has(#ps) button').click(); await ap.waitForTimeout(1500);
const ana = await (await ctx()).newPage(); await ana.goto(B + '/account/login'); await ana.fill('#email', A); await ana.fill('#password', 'NewGold2027x'); await ana.click('button:has-text("Sign in")'); await waitUrl(ana, /\/account$/);
ok(await ana.locator('.acc-tx td:text-is("Refund")').count() === 1 && await ana.locator('.acc-tx .b:has-text("Refunded")').count() === 2, 'refund appears as its own transaction + purchase marked Refunded');
ok(await ana.locator('.acc-bot').count() === 1, 'refunded robot removed from active access');
await ana.goto(B + '/account/transactions/' + o1.order.replace(/\D/g, '')); ok(await ana.locator('text=Refunded €').count() === 1, 'detail timeline shows refund');
// activation guard for unclaimed purchase
const Dm = `dan.${RUN}@test.al`;
const d1 = await order({ name: 'Dan', email: Dm, telegram: '@dan' + RUN }); const d2 = await order({ name: 'Dan', email: Dm, telegram: '@dan' + RUN });
await pay(d1.key).send(); await pay(d2.key).send(); await mails();
await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(Dm)); await ap.locator('a', { hasText: d2.order.replace('GG-', '#GG-') }).first().click(); await waitUrl(ap, /terms\/\d+/);
await ap.click('button:has-text("Konfirmo instalimin dhe aktivizimin")'); await waitUrl(ap, /err=needslogin/);
ok(await ap.locator('text=i përket një llogarie ekzistuese').count() === 1, 'staff cannot activate an unclaimed purchase');
await ap.goto(B + '/admin/customers'); ok(await ap.locator('text=presin që pronari').count() === 1, 'admin warned about purchases awaiting login');

console.log('10) Mobile layout');
const mob = await browser.newContext({ ...devices['iPhone 13'], extraHTTPHeaders: { 'x-forwarded-for': rnd() } }); const mp = await mob.newPage();
await mp.goto(B + '/account/login'); await mp.fill('#email', A); await mp.fill('#password', 'NewGold2027x'); await mp.click('button:has-text("Sign in")'); await waitUrl(mp, /\/account$/);
ok(await mp.locator('.acc-card').count() === 3 && await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile cards, no horizontal scroll');
await mp.screenshot({ path: '/tmp/acc-mobile.png', fullPage: true });
await mp.goto(B + '/account/transactions/' + key4n); await mp.screenshot({ path: '/tmp/acc-detail.png', fullPage: true });

await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
