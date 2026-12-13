import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import crypto from 'crypto';
const B = 'http://localhost:3100'; const phase = process.argv[2];
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(sec));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const mails = () => fetch('http://localhost:3998/_mail').then((r) => r.json());
const waitUrl = async (p, re) => { for (let i = 0; i < 80; i++) { if (re.test(p.url())) { await p.waitForTimeout(300); return; } await p.waitForTimeout(250); } throw new Error('timeout ' + re + ' ' + p.url()); };
const b = await chromium.launch();
const admin = await b.newContext(); await admin.addCookies([{ name: 'gg_session', value: tok, url: B }]); const ap = await admin.newPage();
const pay = async (key) => { const raw = JSON.stringify({ type: 'payment.succeeded', data: { id: 'pay_' + crypto.randomBytes(5).toString('hex'), status: 'paid', metadata: { order_key: key } } }), id = 'msg_' + crypto.randomBytes(5).toString('hex'), ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', Buffer.from('ws_testsecret123')).update(`${id}.${ts}.${raw}`).digest('base64');
  return fetch(B + '/api/whop/webhook', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig, 'content-type': 'application/json' }, body: raw }); };
const order = (p, email) => p.evaluate(async (e) => (await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ robot: 'gg-bot-4', name: 'Refund Tester', email: e, telegram: '@rt' + Date.now(), method: 'WHOP', delivery: 'EMAIL', lang: 'en', terms: { accepted: true, version: '1.0' } }) })).json(), email);
async function notice(email, n) {
  await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(email)); await ap.locator(`tbody tr:has-text("GG-${n}") a`).first().click(); await waitUrl(ap, /\/admin\/terms\/\d+/);
  const u = ap.url(); await ap.click('button:has-text("Konfirmo instalimin dhe aktivizimin")'); await ap.waitForTimeout(1000); await ap.goto(u);
  await ap.click('button:has-text("Dërgo njoftimin tani")'); await ap.waitForTimeout(1200);
}
if (phase === 'one') {
  await mails();
  const RUN = Date.now().toString(36), email = `refund.${RUN}@test.al`;
  const c = await b.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.77.' + (Date.now() % 200) + '.3' } }); const p = await c.newPage(); await p.goto(B + '/robot');
  const o1 = await order(p, email); await pay(o1.key);
  const link = (await mails()).find((m) => String(m.to).includes(email)).text.match(/http:\/\/localhost:3100\/account\/activate\?token=[\w-]+/)[0];
  await p.goto(link); await p.fill('#password', 'RefundTest2026'); await p.fill('#confirm', 'RefundTest2026'); await p.click('button:has-text("Activate account")'); await waitUrl(p, /welcome/);
  const n1 = o1.order.replace('GG-', '');
  await p.goto(B + `/account/transactions/${n1}`);
  ok((await p.textContent('#refund')).includes('starts when we confirm in writing'), 'before installation: explains when the 72 hours start, button available');
  await notice(email, n1);
  await p.goto(B + `/account/transactions/${n1}`); await p.waitForTimeout(1500);
  const cd = await p.textContent('#refund .b'); ok(/^7[01]:\d{2}:\d{2} left$/.test(cd.trim()), 'after installation notice: live countdown shown → ' + cd.trim());
  await p.goto(B + '/account'); ok(/Refund period: \d{2}:\d{2}:\d{2}/.test(await p.textContent('.acc-bot')), 'countdown also on the dashboard robot card');
  await p.goto(B + `/account/transactions/${n1}`);
  await p.click('#refund button:has-text("Request a refund")'); await p.check('input[name=confirm]'); await p.click('button:has-text("Send refund request")'); await waitUrl(p, /refund=sent/);
  ok((await p.textContent('#refund')).includes('Received — being processed'), 'request sent → status "Received — being processed"');
  ok((await mails()).some((m) => String(m.to).includes(email) && /Refund request received/.test(m.subject)), 'customer receives confirmation email');
  await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(email)); ok(/REQUESTED|KËRKUAR|Kërkuar/i.test(await ap.textContent('body')), 'request recorded automatically in Terms Acceptance with exact time');
  await p.goto(B + `/account/transactions/${n1}`); ok(await p.locator('#refund button:has-text("Request a refund")').count() === 0, 'no second request possible');
  // admini: pranon me një klik
  await ap.goto(B + '/admin/terms?q=' + encodeURIComponent(email)); await ap.locator(`tbody tr:has-text("GG-${n1}") a`).first().click(); await waitUrl(ap, /\/admin\/terms\/\d+/);
  ok(await ap.locator('text=Klienti kërkoi rimbursim').count() === 1, 'admin: simple box "Klienti kërkoi rimbursim" with amount');
  await ap.screenshot({ path: '/tmp/admin-refund.png', fullPage: true });
  await ap.click('button:has-text("Prano rimbursimin")'); await waitUrl(ap, /ok=decided/);
  ok(await ap.locator('text=✓ RIMBURSUAR').count() === 1, 'admin: after one click shows RIMBURSUAR');
  await ap.goto(B + '/admin/orders?q=' + encodeURIComponent(email)); ok(/Rimbursuar|REFUNDED/i.test(await ap.textContent(`tbody tr:has-text("GG-${n1}")`)), 'sales list shows the sale as Rimbursuar/REFUNDED');
  await p.goto(B + `/account/transactions/${n1}`); ok(/Refunded/.test(await p.textContent('body')), 'customer sees Refunded');
  ok((await mails()).some((m) => String(m.to).includes(email) && /refund was processed/.test(m.subject)), 'customer gets "refund processed" email');
  // dy porosi të tjera për testin e skadimit
  const o2 = await order(p, email); await pay(o2.key); const o3 = await order(p, email); await pay(o3.key);
  await notice(email, o2.order.replace('GG-', '')); await notice(email, o3.order.replace('GG-', ''));
  fs.writeFileSync('/tmp/refund-state.json', JSON.stringify({ email, n2: Number(o2.order.replace('GG-', '')), n3: Number(o3.order.replace('GG-', '')) }));
}
if (phase === 'two') {
  const st = JSON.parse(fs.readFileSync('/tmp/refund-state.json', 'utf8'));
  const c = await b.newContext(); const p = await c.newPage();
  await p.goto(B + '/account/login'); await p.fill('#email', st.email); await p.fill('#password', 'RefundTest2026'); await p.click('button:has-text("Sign in")'); await waitUrl(p, /\/account(\?|$)/);
  // porosia 3: afati ka kaluar
  await p.goto(B + `/account/transactions/${st.n3}`);
  ok(await p.locator('#refund button[disabled]:has-text("Request a refund")').count() === 1 && (await p.textContent('#refund')).includes('refund period has ended'), 'after 72 hours: button disabled with explanation');
  // porosia 2: afati mbaron pas pak sekondash → butoni fiket vetë
  await p.goto(B + `/account/transactions/${st.n2}`);
  ok(await p.locator('#refund button:not([disabled]):has-text("Request a refund")').count() === 1, 'seconds before the deadline: button active');
  for (let i = 0; i < 90 && !(await p.locator('#refund button[disabled]').count()); i++) await p.waitForTimeout(1000);
  console.log('    countdown text before reaching 0 was shown; now:', (await p.textContent('#refund')).slice(0, 80));
  ok(await p.locator('#refund button[disabled]:has-text("Request a refund")').count() === 1, 'when the countdown reaches 0 the button switches off by itself (no page reload)');
  // serveri refuzon edhe nëse dikush e dërgon formularin pas afatit (ora e shfletuesit e ndalur)
  const c2 = await b.newContext(); await c2.addCookies(await c.cookies()); const p2 = await c2.newPage();
  await p2.clock.install({ time: Date.now() - 60_000 }); await p2.clock.pauseAt(Date.now() - 60_000);
  await p2.goto(B + `/account/transactions/${st.n2}`);
  if (await p2.locator('#refund button:not([disabled]):has-text("Request a refund")').count()) {
    await p2.click('#refund button:has-text("Request a refund")'); await p2.check('input[name=confirm]'); await p2.click('button:has-text("Send refund request")'); await waitUrl(p2, /refund=/);
    ok(p2.url().includes('refund=closed'), 'late submission (manipulated browser clock) rejected by the server');
  } else ok(false, 'could not open form with frozen clock');
}
await b.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
