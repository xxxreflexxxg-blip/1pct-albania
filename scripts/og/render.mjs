// Gjeneron imazhet e parapamjes së linkeve (Open Graph, 1200×630) dhe ikonat e aplikacionit.
// Përdorimi: FONTS=/rruga/te/fontet node scripts/og/render.mjs   (kërkon playwright)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const PW = process.env.PLAYWRIGHT || 'playwright';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FONTS = process.env.FONTS;
const font = (fam, w, file) => `@font-face{font-family:'${fam}';font-weight:${w};src:url('data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, file)).toString('base64')}') format('woff2')}`;
const CSS = [
  font('Sora', 700, 'fontsource-sora-5.3.1/package/files/sora-latin-700-normal.woff2'),
  font('Sora', 800, 'fontsource-sora-5.3.1/package/files/sora-latin-800-normal.woff2'),
  font('Inter', 500, 'fontsource-inter-5.3.2/package/files/inter-latin-500-normal.woff2'),
  font('Inter', 600, 'fontsource-inter-5.3.2/package/files/inter-latin-600-normal.woff2'),
  font('Mono', 600, 'fontsource-jetbrains-mono-5.3.1/package/files/jetbrains-mono-latin-600-normal.woff2'),
].join('\n');
const robot = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, 'public/img', `robot-${n}.svg`)).toString('base64');

const PAGES = [
  { file: 'home', eyebrow: 'EXPERT ADVISOR · METATRADER 5 · XAUUSD', title: ['Gold trades every day.', '<em>Our robot</em> does too.'], sub: 'Automated gold trading robots with SL & TP on every order and hedge recovery.', chips: ['4 versions · from Free', 'Installation on Telegram', '72-hour refund window'], robot: 'gg-scalper-al', glow: '#D9262F', stat: ['2026 BACKTEST', '$1,000 → $15,381'] },
  { file: 'results', eyebrow: 'RESULTS · UPDATED REGULARLY', title: ['Results.', '<em>With sources.</em>'], sub: 'Profit, max drawdown and trades for every robot, each labelled real, demo or backtest.', chips: ['30 days · 90 days · 2026', 'Max drawdown shown', '87.3% winning trades*'], robot: 'gg-bot-10', glow: '#E9B949', stat: ['POSITIVE MONTHS · 2026', '11 / 11'], foot: '*2026 backtest, GG SCALPER AL. Past results do not guarantee future results.' },
  { file: 'robot', eyebrow: 'GG SCALPER AL · 20 ENTRIES', title: ['The full version.', '<em>20 trading windows.</em>'], sub: 'Time-window breakouts on XAUUSD with fixed SL & TP, hedge recovery and fixed lot or % risk.', chips: ['MetaTrader 5', 'XAUUSD · M15', '€800 one-time'], robot: 'gg-scalper-al', glow: '#D9262F', stat: ['ENTRIES', '20'] },
  { file: 'checkout', eyebrow: 'SECURE CHECKOUT', title: ['Choose your robot.', '<em>Pay securely.</em>'], sub: 'Card, Apple Pay and Google Pay via Whop, or USDT TRC20. Payment is confirmed automatically.', chips: ['Card · Apple Pay', 'USDT TRC20', 'Instant confirmation'], robot: 'gg-bot-4', glow: '#3FBF8A', stat: ['FROM', '€400'] },
  { file: 'free', eyebrow: 'GG BOT FREE · €0', title: ['Your robot,', '<em>free in 3 steps.</em>'], sub: 'Open an MT5 account with our partner, send your MT5 ID and we install GG BOT FREE for you.', chips: ['No payment', 'MetaTrader 5', 'Help on Telegram'], robot: 'gg-bot-free', glow: '#5B8DEF', stat: ['PRICE', '€0'] },
  { file: 'terms', eyebrow: 'THEONEPERCENT · GG BOT', title: ['Terms of Service', '<em>& Refund Policy.</em>'], sub: '72-hour change-of-mind window after activation. English, Albanian and Arabic.', chips: ['Version 1.0', '72-hour refund window', 'Statutory rights protected'], robot: null, glow: '#7FE0A8', stat: null },
];

const html = (p) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;background:#04060A;font-family:Inter,sans-serif;color:#F4F3F0}
.bg{position:absolute;inset:0;background-image:linear-gradient(#0E131A 1px,transparent 1px),linear-gradient(90deg,#0E131A 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(ellipse at 70% 40%,#000 30%,transparent 75%)}
.glow{position:absolute;right:-120px;top:-60px;width:760px;height:760px;border-radius:50%;background:radial-gradient(circle,${p.glow}55,transparent 62%)}
.wrap{position:relative;display:flex;height:100%;padding:58px 64px}
.left{flex:1 1 auto;display:flex;flex-direction:column;min-width:0;padding-right:${p.robot ? 20 : 0}px}
.logo{display:flex;align-items:center;gap:14px}.badge{position:relative;width:56px;height:56px;border-radius:17px;background:linear-gradient(145deg,#F0434C,#B3161F);display:flex;align-items:center;justify-content:center;font:800 21px Sora;box-shadow:inset 0 1px 0 #FF9AA0,0 12px 30px -10px #D9262FCC}
.badge i{position:absolute;top:9px;right:9px;width:7px;height:7px;border-radius:9px;background:#E9B949}
.brand b{display:block;font:700 20px Sora;letter-spacing:6px}.brand span{font:600 12px Mono;letter-spacing:3.5px;color:#8E97A3}
.eyebrow{margin-top:44px;font:600 15px Mono;letter-spacing:3px;color:#FF6B72}
h1{margin-top:16px;font:800 ${p.robot ? 60 : 68}px/1.02 Sora;letter-spacing:-2.4px}
h1 em{font-style:normal;background:linear-gradient(100deg,#FF4A53 10%,#FF8A60 55%,#E9B949);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:20px;font:500 23px/1.4 Inter;color:#AEB6C0;max-width:${p.robot ? 640 : 900}px}
.chips{margin-top:auto;display:flex;gap:10px;flex-wrap:wrap}
.chip{padding:11px 18px;border-radius:999px;background:#0B0F15;border:1px solid #232B37;font:600 17px Inter;color:#E6E8EB}
.chip:first-child{border-color:#5C2124;background:#1A0B0E;color:#FFB3B7}
.foot{margin-top:12px;font:500 13px Inter;color:#6F7883}
.domain{position:absolute;right:64px;bottom:40px;font:600 16px Mono;letter-spacing:2px;color:#8E97A3}
.right{position:relative;flex:0 0 380px;display:flex;align-items:center;justify-content:center}
.card{position:relative;width:340px;height:425px;border-radius:44px;padding:2px;background:linear-gradient(160deg,${p.glow},#262E3A 45%,#E9B94988);box-shadow:0 60px 120px -40px ${p.glow}AA}
.card img{display:block;width:100%;height:100%;object-fit:cover;border-radius:42px;background:#05070A}
.stat{position:absolute;left:-46px;bottom:56px;padding:14px 20px;border-radius:20px;background:#0B0F15EE;border:1px solid #262E3A;box-shadow:0 24px 60px -24px #000}
.stat span{display:block;font:600 12px Mono;letter-spacing:1.5px;color:#8E97A3}.stat b{display:block;margin-top:4px;font:800 28px Sora;letter-spacing:-.5px;color:#E9B949}
</style></head><body><div class="bg"></div><div class="glow"></div>
<div class="wrap"><div class="left">
<div class="logo"><div class="badge">1%<i></i></div><div class="brand"><b>ALBANIA</b><span>TRADING ROBOTS</span></div></div>
<div class="eyebrow">${p.eyebrow}</div><h1>${p.title.join('<br>')}</h1><p class="sub">${p.sub}</p>
<div class="chips">${p.chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>${p.foot ? `<p class="foot">${p.foot}</p>` : ''}
</div>${p.robot ? `<div class="right"><div class="card"><img src="${robot(p.robot)}"></div>${p.stat ? `<div class="stat"><span>${p.stat[0]}</span><b>${p.stat[1]}</b></div>` : ''}</div>` : ''}</div>
${p.robot ? '' : '<div class="domain">ONEGGBOT.COM</div>'}</body></html>`;

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const p of PAGES) {
  await page.setContent(html(p), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, 'public/og', `${p.file}.png`) });
  console.log('og', p.file);
}
// ikonat: favicon PNG, apple-touch-icon, ikonat e manifestit
const icon = (size, pad) => `<!doctype html><html><head><style>${CSS}*{margin:0}body{width:${size}px;height:${size}px;background:#04060A;display:flex;align-items:center;justify-content:center}
.b{position:relative;width:${size - pad * 2}px;height:${size - pad * 2}px;border-radius:${Math.round((size - pad * 2) * 0.27)}px;background:linear-gradient(145deg,#F0434C,#B3161F);display:flex;align-items:center;justify-content:center;font:800 ${Math.round(size * 0.36)}px Sora;color:#fff;letter-spacing:-1px}
.b i{position:absolute;top:${Math.round(size * 0.16)}px;right:${Math.round(size * 0.16)}px;width:${Math.round(size * 0.09)}px;height:${Math.round(size * 0.09)}px;border-radius:50%;background:#E9B949}</style></head><body><div class="b">1%<i></i></div></body></html>`;
for (const [name, size, pad] of [['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 64], ['favicon-32.png', 32, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(icon(size, pad)); await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, 'public', name), omitBackground: false });
  console.log('icon', name);
}
await b.close();
