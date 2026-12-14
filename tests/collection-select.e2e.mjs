import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch(); let bad = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
for (const [w, lang] of [[1440, 'sq'], [390, 'sq'], [390, 'en'], [1280, 'en']]) {
  const c = await b.newContext({ viewport: { width: w, height: 850 }, hasTouch: w < 700 }); await c.addInitScript((l) => localStorage.setItem('gg_lang', l), lang);
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:3100/', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  await p.locator('#koleksioni').scrollIntoViewIfNeeded(); await p.waitForTimeout(1300);
  const cards = p.locator('.kol-card'); ok(await cards.count() === 4, `${w}/${lang} 4 karta`);
  await cards.nth(1).click(); await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ name: document.querySelector('.kol-name').textContent.trim(), price: document.querySelector('.kol-price').textContent.trim(),
    on: [...document.querySelectorAll('.kol-card')].map((c) => c.classList.contains('on')), pressed: document.querySelectorAll('.kol-card')[1].getAttribute('aria-pressed'),
    href: document.querySelector('.kol-buy .btn-red').getAttribute('href'), tabSel: [...document.querySelectorAll('#koleksioni .tab')].map((t) => t.getAttribute('aria-selected')),
    tabsShown: getComputedStyle(document.querySelector('#koleksioni .robot-tabs')).display !== 'none', h2: document.querySelector('.kol-h2').textContent }));
  ok(st.name === 'GG BOT 4' && st.price === '€400' && st.href === '/pagesa', `${w}/${lang} karta zgjedh GG BOT 4 (${st.name} ${st.price})`);
  ok(st.on.join() === 'false,true,false,false' && st.pressed === 'true', `${w}/${lang} tregues zgjedhjeje te karta e dytë`);
  ok(st.tabSel[1] === 'true', `${w}/${lang} skeda sinkronizohet`);
  ok(w < 700 ? !st.tabsShown : st.tabsShown, `${w}/${lang} skedat ${w < 700 ? 'fshehur në telefon (kartat janë zgjedhësi)' : 'të dukshme'}`);
  if (st.tabsShown) { await p.locator('#koleksioni .tab').nth(0).click(); await p.waitForTimeout(300); ok((await p.locator('.kol-name').textContent()).trim() === 'GG BOT FREE' && (await p.locator('.kol-buy .btn-red').getAttribute('href')) === '/falas', `${w}/${lang} skeda zgjedh BOT FREE`); }
  console.log('   h2:', st.h2);
  ok(!errs.length, `${w}/${lang} pa gabime JS ${errs.join(';')}`);
  await c.close();
}
await b.close(); console.log(bad ? 'FAILED ' + bad : 'ALL PASSED');
