import { chromium, devices } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const B = 'http://localhost:3100';
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const b = await chromium.launch();
const c = await b.newContext({ ...devices['Pixel 7'] }); await c.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const p = await c.newPage();
await p.goto(B + '/admin');
const man = await p.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'));
ok(man === '/admin.webmanifest', 'admin pages link the admin manifest');
const mj = await (await fetch(B + '/admin.webmanifest')).json();
ok(mj.scope === '/admin' && mj.display === 'standalone' && mj.icons.length === 3, 'manifest: scope /admin, standalone, 3 icons');
for (const i of mj.icons) ok((await fetch(B + i.src)).headers.get('content-type') === 'image/png', `icon ${i.src}`);
await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 15000 });
const reg = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.scope; });
ok(reg === B + '/admin', `service worker active, scope ${reg}`);
// kontrolli zyrtar i Chrome: a mund të instalohet?
const cdp = await c.newCDPSession(p);
await p.reload(); await p.waitForTimeout(1500);
const inst = await cdp.send('Page.getInstallabilityErrors');
ok(inst.installabilityErrors.length === 0, 'Chrome installability check: no errors' + (inst.installabilityErrors.length ? ' → ' + JSON.stringify(inst.installabilityErrors) : ''));
const appMan = await cdp.send('Page.getAppManifest');
ok(!appMan.errors?.length && /1% Paneli/.test(appMan.data || ''), 'Chrome parses the manifest without errors');
// faqja publike NUK merr manifestin e panelit
const pp = await c.newPage(); await pp.goto(B + '/giveaways');
ok((await pp.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'))) !== '/admin.webmanifest', 'public site does not get the admin app manifest');
ok(!(await pp.evaluate(() => navigator.serviceWorker.controller)), 'public pages are not controlled by the admin service worker');
await pp.close();
// pa internet: faqja e njoftimit, jo të dhëna të vjetra
await p.goto(B + '/admin/orders'); await p.waitForTimeout(800);
await c.setOffline(true);
await p.goto(B + '/admin/orders').catch(() => {});
ok(/Nuk ka lidhje me internetin/.test(await p.textContent('body')), 'offline → "Nuk ka lidhje me internetin" page (no stale data)');
await c.setOffline(false);
const cached = await p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
ok(cached.length > 0 && !cached.some((x) => x.startsWith('/admin/') || x === '/admin' || x.startsWith('/api')), `cache holds only static files (${cached.length}), no admin data`);
await p.goto(B + '/admin');
ok(await p.locator('[data-install]').count() === 0, 'install button hidden when browser gives no install prompt');
await p.screenshot({ path: '/tmp/pwa-admin.png' });
// iPhone: butoni + udhëzimet
const ci = await b.newContext({ ...devices['iPhone 13'] }); await ci.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const pi = await ci.newPage(); await pi.goto(B + '/admin'); await pi.waitForTimeout(800);
ok(await pi.locator('[data-install]').count() === 1, 'iPhone: "Instalo aplikacionin" button shown');
await pi.click('[data-install]'); ok(/Add to Home Screen/.test(await pi.textContent('[role=dialog]')), 'iPhone: shows Add to Home Screen steps');
await pi.screenshot({ path: '/tmp/pwa-ios.png' });
const metas = await pi.evaluate(() => ({ cap: document.querySelector('meta[name="mobile-web-app-capable"],meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content'), icon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'), title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content') }));
ok(metas.cap === 'yes' && metas.icon === '/admin-apple-touch-icon.png' && metas.title === '1% Paneli', 'iPhone home-screen tags: capable, icon, title');
// në aplikacion (standalone) butoni fshihet
const cs = await b.newContext({ ...devices['iPhone 13'] }); await cs.addCookies([{ name: 'gg_session', value: tok, url: B }]);
await cs.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); });
const ps = await cs.newPage(); await ps.goto(B + '/admin'); await ps.waitForTimeout(800);
ok(await ps.locator('[data-install]').count() === 0, 'inside the installed app: install button hidden');
// login brenda aplikacionit
const cl = await b.newContext({ ...devices['Pixel 7'] }); const pl = await cl.newPage(); await pl.goto(B + '/admin');
ok(/\/admin\/login/.test(pl.url()) && (await pl.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'))) === '/admin.webmanifest', 'not logged in → login page, also installable');
await b.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
