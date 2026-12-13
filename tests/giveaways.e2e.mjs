import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import crypto from 'crypto';
const B = 'http://localhost:3100';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sec = fs.readFileSync('/home/claude/work/panel/.env', 'utf8').match(/^SESSION_SECRET="?([^"\n]*)/m)[1];
const { SignJWT } = await import('/home/claude/work/panel/node_modules/jose/dist/webapi/index.js').catch(() => import('/home/claude/work/panel/node_modules/jose/dist/node/esm/index.js'));
const tok = await new SignJWT({ uid: 1, role: 'OWNER', name: 'O', email: 't', sv: 0 }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(new TextEncoder().encode(sec));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const RUN = Date.now().toString(36);
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const waitUrl = async (p, re) => { for (let i = 0; i < 120; i++) { if (re.test(p.url())) { await p.waitForTimeout(300); return; } await p.waitForTimeout(250); } throw new Error('timeout ' + re + ' ' + p.url()); };
const zb = (h) => { let n = 0; for (const b of h) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; };
const solve = (c, bits) => { for (let n = 0; ; n++) if (zb(crypto.createHash('sha256').update(`${c}:${n}`).digest()) >= bits) return String(n); };
async function api(slug, body, theIp = ip(), opts = {}) {
  const ch = await (await fetch(`${B}/api/giveaways/${slug}/challenge`, { headers: { 'x-forwarded-for': theIp, 'user-agent': UA } })).json();
  if (!opts.noWait) await new Promise((r) => setTimeout(r, opts.wait ?? 0));
  const solution = opts.badSolution ? '1' : solve(ch.challenge, ch.bits);
  const r = await fetch(`${B}/api/giveaways/${slug}/enter`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': theIp, 'user-agent': UA }, body: JSON.stringify({ agree: true, ...body, challenge: opts.challenge ?? ch.challenge, solution: opts.solution ?? solution }) });
  return { status: r.status, ...(await r.json()), _ch: ch.challenge, _sol: solution };
}

const b = await chromium.launch();
const admin = await b.newContext({ userAgent: UA, viewport: { width: 1400, height: 900 } }); await admin.addCookies([{ name: 'gg_session', value: tok, url: B }]);
const ap = await admin.newPage();
const errs = []; ap.on('pageerror', (e) => errs.push(e.message));

async function create(title, extra = {}) {
  await ap.goto(B + '/admin/giveaways/new');
  await ap.fill('#gt', title);
  const prizes = extra.prizes || [['GG BOT 10', 1, '550']];
  for (const [i, [n, qn, v]] of prizes.entries()) {
    if (i > 0) await ap.click('[data-add-prize]');
    await ap.locator('input[name=p_name]').nth(i).fill(n); await ap.locator('input[name=p_qty]').nth(i).fill(String(qn)); await ap.locator('input[name=p_value]').nth(i).fill(v);
  }
  await ap.click('summary:has-text("Më shumë opsione")');
  if (extra.slug) await ap.fill('#gs', extra.slug);
  await ap.fill('#gd', 'A full GG BOT 10 licence with installation on your MT5 account.');
  if (extra.ends) await ap.fill('#gea', extra.ends);
  if (extra.banner) await ap.setInputFiles('#gb', '/home/claude/work/panel/public/icon-512.png');
  if (extra.verify) await ap.check('input[name=require_email_verification]');
  if (extra.publish === false) await ap.uncheck('input[name=start_now]');
  await ap.click('button:has-text("Krijo giveaway")'); await waitUrl(ap, /\/admin\/giveaways\/\d+\?ok=(created|launched)/);
  const id = Number(ap.url().match(/giveaways\/(\d+)/)[1]);
  return { id, slug: (await ap.textContent('.top .row ~ *, body')).match(/\/giveaways\/([a-z0-9-]+)/)?.[1] };
}

console.log('— krijimi');
const g1 = await create(`Win a GG BOT 10 ${RUN}`, { banner: true, ends: '2027-06-30T20:00' });
const slug = `win-a-gg-bot-10-${RUN}`;
ok(/Live · pranon pjesëmarrës/.test(await ap.textContent('.top')), 'admin creates giveaway with banner and starts it in one step');
ok((await (await fetch(`${B}/api/giveaways/banner/${g1.id}?v=1`)).headers.get('content-type')) === 'image/png', 'banner served (PNG, magic-byte checked)');

console.log('— faqja publike + pjesëmarrja në shfletues');
const pub = await b.newContext({ userAgent: UA, viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'x-forwarded-for': ip() } });
const pp = await pub.newPage(); pp.on('pageerror', (e) => errs.push('public: ' + e.message));
await pp.goto(B + '/giveaways');
const card = pp.locator('article.gw-card', { hasText: `Win a GG BOT 10 ${RUN}` });
ok(await card.locator('.gw-badge.on:has-text("GIVEAWAY ACTIVE")').count() === 1, 'active card with green GIVEAWAY ACTIVE badge');
ok(await card.locator('.gw-cd').count() === 1 && await card.locator('img').count() === 1 && /0\s+participants/.test(await card.locator('.gw-count').textContent()), 'card shows banner, countdown, live counter 0');
ok(await pp.waitForSelector('header nav a[href="/giveaways"]', { state: 'attached', timeout: 8000 }).then(() => true, () => false), '"Giveaways" link in the navigation');
await pp.screenshot({ path: '/tmp/gw-list.png' });
await pp.goto(B + `/giveaways/${slug}`);
ok((await pp.title()).includes('Giveaway'), 'own shareable URL /giveaways/{slug}');
await pp.click('[data-join]');
await pp.fill('input[name=name]', 'Elvis Uzhuri'); await pp.fill('input[name=email]', `Elvis.Test+gw${RUN}@Gmail.com`); await pp.fill('input[name=telegram]', `@ElvisTest_${RUN}`);
await pp.waitForTimeout(4200);
await pp.screenshot({ path: '/tmp/gw-form.png' });
await pp.check('.gw-f .chk input'); await pp.click('button:has-text("Enter giveaway")');
await pp.waitForSelector('.gw-ticket', { timeout: 20000 });
const t1 = await pp.textContent('.gw-ticket b');
ok(/You're officially entered! 🎉/.test(await pp.textContent('.gw-modal')) && /Good luck!/.test(await pp.textContent('.gw-modal')) && t1 === '#000001', `success message + ticket ${t1}`);
await pp.screenshot({ path: '/tmp/gw-success.png' });
await pp.click('.gw-modal button:has-text("Close")');
await pp.waitForTimeout(1500);
ok(/1\s+participants/.test(await pp.textContent('.gw-panel .gw-count')), 'live counter updates to 1 after joining');

console.log('— dublikatat dhe validimi');
let r = await api(slug, { name: 'Copy Cat', email: `elvistest@gmail.com`.replace('elvistest', `elvis.test`) .replace('@', `+other${RUN}@`).replace(`+other${RUN}`, '') , telegram: '@another' + RUN });
// elvis.test@gmail.com normalizon në elvistest@gmail.com: email i ndryshëm nga ai i regjistruar (elvistest+gw..)? jo: +tag hiqet → i njëjti
ok(r.status === 409 && r.code === 'DUP_EMAIL', 'same Gmail with dots/+tag/uppercase → duplicate email rejected');
r = await api(slug, { name: 'Copy Cat', email: `other.${RUN}@example.com`, telegram: `ELVISTEST_${RUN}` });
ok(r.status === 409 && r.code === 'DUP_TELEGRAM', 'same Telegram in different case, without @ → duplicate rejected');
r = await api(slug, { name: 'Copy Cat', email: `other2.${RUN}@example.com`, telegram: `https://t.me/elvistest_${RUN}` });
ok(r.status === 409 && r.code === 'DUP_TELEGRAM', 't.me link of same username → duplicate rejected');
r = await api(slug, { name: 'X', email: 'bad', telegram: '@ok_user1' }); ok(r.status === 400 && r.field === 'name', 'invalid name rejected (server-side)');
r = await api(slug, { name: 'Good Name', email: 'not-an-email', telegram: '@ok_user1' }); ok(r.status === 400 && r.field === 'email', 'invalid email rejected');
r = await api(slug, { name: 'Good Name', email: `g${RUN}@example.com`, telegram: '@ab' }); ok(r.status === 400 && r.field === 'telegram', 'invalid Telegram rejected');
r = await api(slug, { name: 'Good Name', email: `g${RUN}@example.com`, telegram: '@good_user1', agree: false }); ok(r.status === 400 && r.field === 'agree', 'rules agreement required');

console.log('— CAPTCHA');
r = await api(slug, { name: 'Bot Bot', email: `bot${RUN}@example.com`, telegram: `@botuser_${RUN}` }, ip(), { badSolution: true }); ok(r.status === 400 && r.retryCaptcha, 'wrong proof-of-work → rejected');
const first = await api(slug, { name: 'Real Person', email: `real${RUN}@example.com`, telegram: `@realperson_${RUN}` });
r = await api(slug, { name: 'Replay Bot', email: `replay${RUN}@example.com`, telegram: `@replay_${RUN}` }, ip(), { challenge: first._ch, solution: first._sol });
ok(first.ok && r.status === 400 && r.retryCaptcha, 'reused (replayed) CAPTCHA token → rejected');
r = await fetch(`${B}/api/giveaways/${slug}/enter`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip() }, body: JSON.stringify({ name: 'No Captcha', email: `nc${RUN}@example.com`, telegram: '@nocaptcha1', agree: true }) });
ok(r.status === 400, 'request without CAPTCHA → rejected');

console.log('— njëkohësisht: 25 regjistrime + 6 dublikata të njëjta');
const conc = await Promise.all(Array.from({ length: 25 }, (_, i) => api(slug, { name: `Person ${i} Test`, email: `p${i}.${RUN}@example.com`, telegram: `@person${i}_${RUN}` })));
const tickets = conc.filter((x) => x.ok).map((x) => x.ticket);
ok(tickets.length === 25 && new Set(tickets).size === 25, `25 parallel entries → 25 unique tickets`);
const dups = await Promise.all(Array.from({ length: 6 }, () => api(slug, { name: 'Same Person', email: `same.${RUN}@example.com`, telegram: `@sameperson_${RUN}` })));
ok(dups.filter((x) => x.ok).length === 1 && dups.filter((x) => x.status === 409).length === 5, '6 parallel identical entries → exactly 1 accepted, 5 duplicates');

console.log('— kufiri i kërkesave dhe IP e përbashkët');
const shared = ip();
const fam = [];
for (let i = 0; i < 3; i++) fam.push(await api(slug, { name: `Family Member${i}`, email: `fam${i}.${RUN}@example.com`, telegram: `@family${i}_${RUN}` }, shared, { wait: 0 }));
ok(fam.every((x) => x.ok), '3 people on the same network are NOT blocked');
let last; for (let i = 0; i < 7; i++) last = await api(slug, { name: `Spam Mer${i}`, email: `spam${i}.${RUN}@example.com`, telegram: `@spammer${i}_${RUN}` }, shared);
ok(last.status === 429, 'burst from one IP beyond limit → 429 rate limited');

console.log('— paneli: kërkim, filtra, sinjale, CSV, skualifikim');
await ap.goto(B + `/admin/giveaways/${g1.id}?q=elvis#participants`);
ok((await ap.locator('#participants ~ .tblwrap tbody tr, .tblwrap tbody tr').filter({ hasText: 'Elvis Uzhuri' }).count()) === 1, 'search by name');
await ap.goto(B + `/admin/giveaways/${g1.id}?q=%23000001#participants`); ok(/Elvis Uzhuri/.test(await ap.textContent('body')), 'search by ticket #000001');
await ap.goto(B + `/admin/giveaways/${g1.id}?f=flagged#participants`); ok(/I njëjti rrjet|Formular shumë i shpejtë/.test(await ap.textContent('body')), 'suspicious filter shows flagged entries (shared network / fast form)');
const csv = await (await admin.request.get(B + `/admin/giveaways/${g1.id}/export`)).text();
ok(csv.includes('ticket,full_name,email,telegram') && csv.includes('#000001') && csv.split('\n').length >= 30, 'CSV export with all participants');
ok((await (await fetch(B + `/admin/giveaways/${g1.id}/export`, { redirect: 'manual' })).status) >= 300, 'CSV export requires admin login');
await ap.goto(B + `/admin/giveaways/${g1.id}?q=person3_#participants`);
await ap.click('summary:has-text("Skualifiko")');
await ap.fill('form:has(input[name=reason]) input[name=reason]', 'Fake account created for the giveaway');
await ap.click('form:has(input[name=reason]) button:has-text("OK")'); await waitUrl(ap, /ok=dq/);
await ap.goto(B + `/admin/giveaways/${g1.id}?f=dq#participants`); ok(/Fake account created/.test(await ap.textContent('body')), 'disqualify with recorded reason');
const countBefore = Number((await (await fetch(`${B}/api/giveaways/${slug}/stats`)).json()).participants);

console.log('— giveaway bosh');
const g2 = await create(`Empty Giveaway ${RUN}`);
await ap.screenshot({ path: '/tmp/gw-adm-new.png', fullPage: true });
await ap.click('[data-draw]').catch(() => {});
ok(await ap.locator('[data-draw][disabled]').count() === 1, 'empty giveaway: draw button disabled (0 eligible)');

console.log('— dy shorte njëkohësisht');
const p1 = await admin.newPage(), p2 = await admin.newPage();
for (const p of [p1, p2]) { await p.goto(B + `/admin/giveaways/${g1.id}`); await p.click('[data-draw]'); }
const modalText = await p1.textContent('[role=dialog]');
ok(new RegExp(`select a winner from ${countBefore} eligible participants`).test(modalText), `confirmation modal: "…from ${countBefore} eligible participants?"`);
await Promise.all([p1.click('[data-confirm-draw]'), p2.click('[data-confirm-draw]')]);
await waitUrl(p1, /\/live$/); await waitUrl(p2, /\/live$/);
await p1.waitForSelector('[data-start]'); await p2.waitForSelector('[data-start]');
await ap.goto(B + `/admin/giveaways/${g1.id}`);
const histRows = await ap.locator('[data-history] tbody tr').count();
ok(histRows === 1, 'two simultaneous draw clicks → exactly ONE draw saved');
const wTicket = (await ap.textContent('#winner')).match(/#\d{6}/)[0];
ok(/Përfunduar/.test(await ap.textContent('.top')), 'registrations closed: status COMPLETED');
r = await api(slug, { name: 'Too Late', email: `late${RUN}@example.com`, telegram: `@toolate_${RUN}` });
ok(r.status === 400 && /closed/i.test(r.message), 'entry after draw → rejected (list frozen)');

console.log('— ekrani live');
const lv = p1;
const html = await lv.content();
ok(!/@example\.com|@gmail\.com/i.test(html), 'live mode HTML contains NO participant emails');
await lv.click('[data-start]', { force: true });
await lv.waitForTimeout(3000); await lv.screenshot({ path: '/tmp/gw-live-spin.png' });
await lv.waitForSelector('.lv-reveal', { timeout: 20000 });
await lv.waitForTimeout(1200); await lv.screenshot({ path: '/tmp/gw-live-win.png' });
const rev = await lv.textContent('.lv-card');
ok(rev.includes('CONGRATULATIONS!') && rev.includes(wTicket) && /YOU WON GG BOT 10!/.test(rev), `reveal shows server winner ${wTicket}`);
await lv.reload(); await lv.click('[data-start]', { force: true }); await lv.waitForSelector('.lv-reveal', { timeout: 20000 });
ok((await lv.textContent('.lv-card')).includes(wTicket), 'refresh + replay → same saved winner');
await lv.click('[data-replay]'); await lv.waitForSelector('.lv-reveal', { timeout: 20000 });
ok((await lv.textContent('.lv-card')).includes(wTicket), 'Replay button → same winner');

console.log('— historiku publik');
await pp.goto(B + '/giveaways');
const prev = pp.locator('section:has(#h-prev) article', { hasText: `Win a GG BOT 10 ${RUN}` });
const prevTxt = await prev.textContent();
ok(await prev.locator('.gw-badge.done:has-text("COMPLETED")').count() === 1 && prevTxt.includes(wTicket) && /@\w{2}\*+\w/.test(prevTxt), 'Previous Giveaways: COMPLETED badge, winner first name, masked Telegram, ticket');
ok(!/@example\.com|@gmail\.com/i.test(await pp.content()), 'public pages show no emails');
await pp.goto(B + `/giveaways/${slug}`); ok((await pp.textContent('.gw-panel')).includes(wTicket) && await pp.locator('[data-join]').count() === 0, 'giveaway page shows winner, no join button');
await pp.screenshot({ path: '/tmp/gw-done.png' });

console.log('— menaxhimi i fituesit dhe shorti i ri');
await ap.goto(B + `/admin/giveaways/${g1.id}`);
ok(/@example\.com|@gmail\.com/i.test(await ap.textContent('#winner')) && /t\.me\//.test(await ap.innerHTML('#winner')), 'admin sees full winner details + Telegram contact');
await ap.locator('#winner summary').click();
await ap.selectOption('#rc1', 'UNCLAIMED'); await ap.fill('#rr1', 'Winner did not reply on Telegram');
ap.once('dialog', (d) => d.accept()); await ap.click('button:has-text("Bëj shortin e ri")'); await ap.waitForSelector('#winner .alert');
ok(/Afati i marrjes së dhuratës/.test(await ap.textContent('#winner')), 'redraw for "unclaimed" refused before the claim deadline');
await ap.goto(B + `/admin/giveaways/${g1.id}`);
await ap.locator('#winner summary').click();
await ap.selectOption('#rc1', 'DISQUALIFIED'); await ap.fill('#rr1', 'Winner used two Telegram accounts');
ap.once('dialog', (d) => d.accept()); await ap.click('button:has-text("Bëj shortin e ri")'); await waitUrl(ap, /\/live$/);
await ap.goto(B + `/admin/giveaways/${g1.id}`);
const hist = await ap.textContent('[data-history]');
const w2 = (await ap.textContent('#winner')).match(/#\d{6}/)[0];
ok(/Anuluar · skualifikuar/.test(hist) && /Winner used two Telegram accounts/.test(hist) && w2 !== wTicket, `redraw after disqualification → new winner ${w2}, original kept in history`);
await ap.click('button:has-text("E mori dhuratën")'); await waitUrl(ap, /ok=claim/);
await ap.click('button:has-text("U dorëzua")'); await waitUrl(ap, /ok=claim/);
ok(/U dorëzua/.test(await ap.textContent('#winner .b')), 'mark prize claimed → delivered');
await ap.screenshot({ path: '/tmp/gw-admin.png', fullPage: true });
await ap.goto(B + '/admin/giveaways');
const kp = await ap.textContent('.main');
ok(/Total Giveaways/.test(kp) && /Claimed Prizes/.test(kp) && /Total Prize Value/.test(kp) && /Unique Participants/.test(kp), 'admin statistics shown');
await ap.screenshot({ path: '/tmp/gw-admin-list.png' });

console.log('— konfirmimi i email-it');
await ap.goto(B + '/admin/giveaways/new'); await ap.screenshot({ path: '/tmp/gw-adm-form.png', fullPage: true });
const g3 = await create(`Verify Giveaway ${RUN}`, { verify: true });
const s3 = `verify-giveaway-${RUN}`;
await fetch('http://localhost:3998/_mail');
r = await api(s3, { name: 'Mail Person', email: `mail${RUN}@example.com`, telegram: `@mailperson_${RUN}` });
const st3 = await (await fetch(`${B}/api/giveaways/${s3}/stats`)).json();
ok(r.ok && r.pending && st3.participants === 0, 'with verification: entry pending, not counted');
const m = (await (await fetch('http://localhost:3998/_mail')).json()).find((x) => String(x.to).includes(`mail${RUN}`));
const vlink = m.text.match(/http:\/\/localhost:3100\/giveaways\/verify\?t=[\w-]+/)[0];
await pp.goto(vlink); ok(/Entry confirmed/.test(await pp.textContent('body')), 'email confirmation link activates the entry');
ok((await (await fetch(`${B}/api/giveaways/${s3}/stats`)).json()).participants === 1, 'confirmed entry is counted');

console.log('— disa dhurata, disa fitues');
const g4 = await create(`Mega Giveaway ${RUN}`, { prizes: [['500$ CASH', 1, '500'], ['PS5', 2, ''], ['iPhone 16', 1, '1000'], ['Propfirm 100K', 1, '']] });
const s4 = `mega-giveaway-${RUN}`;
await ap.screenshot({ path: '/tmp/gw-multi-admin.png', fullPage: true });
await pp.goto(B + '/giveaways');
const c4 = await pp.locator('article.gw-card', { hasText: `Mega Giveaway ${RUN}` }).textContent();
ok(/500\$ CASH/.test(c4) && /2×\s*PS5/.test(c4) && /iPhone 16/.test(c4) && /Propfirm 100K/.test(c4), 'public card lists all prizes (500$ CASH, 2× PS5, iPhone 16, Propfirm 100K)');
await pp.screenshot({ path: '/tmp/gw-multi-list.png' });
for (let i = 0; i < 12; i++) await api(s4, { name: `Multi ${['Ana', 'Besa', 'Dritan', 'Erion', 'Fatma', 'Gent', 'Hana', 'Ilir', 'Jona', 'Klea', 'Luan', 'Mira'][i]} Test`, email: `m${i}.${RUN}@example.com`, telegram: `@multi${i}_${RUN}` });
await ap.goto(B + `/admin/giveaways/${g4.id}`);
ok(/PICK 5 RANDOM WINNERS/.test(await ap.textContent('[data-draw]')), 'draw button: "PICK 5 RANDOM WINNERS"');
await ap.click('[data-draw]');
ok(/select 5 winners from 12 eligible participants/.test(await ap.textContent('[role=dialog]')), 'confirmation: 5 winners from 12 participants');
await ap.click('[data-confirm-draw]'); await waitUrl(ap, /\/live$/);
await ap.click('[data-start]', { force: true }); await ap.waitForSelector('.lv-reveal', { timeout: 20000 });
const seen = [];
for (let i = 0; i < 5; i++) {
  const t = await ap.textContent('.lv-card');
  seen.push({ step: t.match(/PRIZE (\d) OF 5/)?.[1], prize: t.match(/YOU WON (.+?)!/)?.[1], ticket: t.match(/#\d{6}/)?.[0] });
  if (i === 4) await ap.screenshot({ path: '/tmp/gw-multi-live.png' });
  await ap.click('[data-next]');
  if (i < 4) await ap.waitForSelector('.lv-reveal', { timeout: 20000 });
}
ok(seen.map((x) => x.step).join('') === '12345' && seen[4].prize === '500$ CASH' && seen[0].prize === 'PROPFIRM 100K', 'live: winners revealed one by one, main prize (500$ CASH) last');
ok(new Set(seen.map((x) => x.ticket)).size === 5, '5 different winners (one prize per person)');
await ap.waitForSelector('[data-all]');
ok(await ap.locator('.lv-bw').count() === 5, 'final board shows all 5 winners');
await ap.screenshot({ path: '/tmp/gw-multi-board.png' });
await ap.goto(B + `/admin/giveaways/${g4.id}`);
ok(await ap.locator('[data-winner]').count() === 5 && (await ap.locator('[data-winner]:has-text("PS5")').count()) === 2, 'admin: 5 winners, PS5 has 2 winners');
const ps5 = ap.locator('[data-winner]:has-text("PS5")').first();
const oldT = (await ps5.textContent()).match(/#\d{6}/)[0];
const slot = await ps5.getAttribute('data-winner');
await ps5.locator('summary').click();
await ps5.locator('select[name=cause]').selectOption('DISQUALIFIED'); await ps5.locator('input[name=reason]').fill('Duplicate account detected');
ap.once('dialog', (d) => d.accept()); await ps5.locator('button:has-text("Bëj shortin e ri")').click(); await waitUrl(ap, /\/live$/);
await ap.goto(B + `/admin/giveaways/${g4.id}`);
const allT = (await ap.textContent('[data-winners]')).match(/#\d{6}/g);
const newT = (await ap.locator(`[data-winner="${slot}"]`).textContent()).match(/#\d{6}/)[0];
ok(newT !== oldT && !seen.filter((x) => x.ticket !== oldT).some((x) => x.ticket === newT) && new Set(allT).size === 5, `redraw only for that PS5 place: ${oldT} → ${newT}, other winners unchanged`);
await pp.goto(B + `/giveaways/${s4}`);
const pd = await pp.textContent('.gw-panel');
ok(/CONGRATULATIONS TO THE WINNERS/.test(pd) && (pd.match(/won /g) || []).length === 5 && !/@example\.com/.test(await pp.content()), 'public page lists 5 winners with their prize, no emails');
await pp.screenshot({ path: '/tmp/gw-multi-done.png', fullPage: true });
const g5 = await create(`Few People ${RUN}`, { prizes: [['Cash 100$', 3, '']] });
for (let i = 0; i < 2; i++) await api(`few-people-${RUN}`, { name: `Few Person${i}`, email: `few${i}.${RUN}@example.com`, telegram: `@fewp${i}_${RUN}` });
await ap.goto(B + `/admin/giveaways/${g5.id}`); await ap.click('[data-draw]');
ok(/do mbeten pa fitues/.test(await ap.textContent('[role=dialog]')), 'more prizes than people: warning before draw');
await ap.click('[data-confirm-draw]'); await waitUrl(ap, /\/live$/);
await ap.goto(B + `/admin/giveaways/${g5.id}`); ok(await ap.locator('[data-winner]').count() === 2, '3 prizes, 2 people → 2 winners (nobody wins twice)');

console.log('— siguria');
const anon = await (await fetch(B + `/admin/giveaways/${g1.id}`, { redirect: 'manual' })).status;
ok(anon >= 300 && anon < 400, 'admin pages require login');
ok(errs.length === 0, 'no JavaScript errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
fs.writeFileSync('/tmp/gw-state.json', JSON.stringify({ g1: g1.id, g2: g2.id }));
await b.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
