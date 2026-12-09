// Krijon llogarinë e parë (owner), robotët dhe rezultatet.
// Përdorimi:  npm run db:seed            (pa porosi shembull)
//             npm run db:seed -- --demo  (shton edhe porosi SHEMBULL për të parë panelin)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const env = Object.fromEntries(
  (fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '').split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, '')]; })
);
for (const [k, v] of Object.entries(env)) if (!process.env[k]) process.env[k] = v;

const url = process.env.DATABASE_URL || 'pglite:./.data/db';
let query, exec, close;
if (url.startsWith('pglite:')) {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = url.slice(7);
  fs.mkdirSync(path.dirname(path.resolve(dir)), { recursive: true });
  const db = new PGlite(dir);
  query = async (t, p = []) => (await db.query(t, p)).rows;
  exec = (t) => db.exec(t);
  close = () => db.close();
} else {
  const postgres = (await import('postgres')).default;
  const sql = postgres(url, { ssl: 'require', prepare: false });
  query = (t, p = []) => sql.unsafe(t, p);
  exec = (t) => sql.unsafe(t);
  close = () => sql.end();
}

await exec(fs.readFileSync('db/schema.sql', 'utf8'));

const email = process.env.SEED_OWNER_EMAIL, pass = process.env.SEED_OWNER_PASSWORD;
if (!email || !pass) throw new Error('Vendos SEED_OWNER_EMAIL dhe SEED_OWNER_PASSWORD te .env');
await query(
  `INSERT INTO users (email, name, password_hash, role) VALUES ($1, 'Owner', $2, 'OWNER') ON CONFLICT (email) DO NOTHING`,
  [email.toLowerCase(), await bcrypt.hash(pass, 12)]
);

const robots = [
  ['gg-bot-free', 'GG BOT FREE', 1, 0, 1, 'robot-gg-bot-free.svg'],
  ['gg-bot-4', 'GG BOT 4', 4, 40000, 2, 'robot-gg-bot-4.svg'],
  ['gg-bot-10', 'GG BOT 10', 10, 55000, 3, 'robot-gg-bot-10.svg'],
  ['gg-scalper-al', 'GG SCALPER AL', 20, 80000, 4, 'robot-gg-scalper-al.svg'],
];
for (const [slug, name, entries, price, sort, img] of robots) {
  await query(
    `INSERT INTO robots (slug, name, entries, price_cents, sort_order, image_url) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (slug) DO NOTHING`,
    [slug, name, entries, price, sort, '/img/' + img]
  );
}

// Rezultatet nga raportet e backtest-it (MT5 Strategy Tester)
const R = {
  'gg-scalper-al': { lot: '0.02', to: '2026-12-02', d: { '30D': [10.1, 1.23, 401, 89.0, '2026-11-02'], '90D': [29.1, 4.74, 1251, 86.5, '2026-09-03'], YEAR: [1438.1, 7.77, 4608, 87.3, '2026-01-01'] } },
  'gg-bot-10':     { lot: '0.02', to: '2026-12-08', d: { '30D': [9.5, 2.97, 233, 83.3, '2026-11-08'], '90D': [32.8, 6.08, 757, 82.8, '2026-09-09'], YEAR: [732.8, 29.53, 2688, 84.8, '2026-01-01'] } },
  'gg-bot-4':      { lot: '0.02', to: '2026-12-08', d: { '30D': [7.0, 6.41, 92, 87.0, '2026-11-08'], '90D': [30.7, 7.51, 285, 87.4, '2026-09-09'], YEAR: [154.2, 24.85, 1034, 88.0, '2026-01-01'] } },
  'gg-bot-free':   { lot: '0.03', to: '2026-12-08', d: { '30D': [5.7, 2.19, 23, 87.0, '2026-11-08'], '90D': [20.7, 2.56, 70, 88.6, '2026-09-09'], YEAR: [72.2, 16.83, 258, 89.9, '2026-01-01'] } },
};
for (const [slug, r] of Object.entries(R)) {
  const [{ id }] = await query('SELECT id FROM robots WHERE slug = $1', [slug]);
  for (const [period, [ret, dd, trades, win, from]] of Object.entries(r.d)) {
    await query(
      `INSERT INTO results (robot_id, period, source, return_pct, max_dd_pct, trades, win_pct, lot, from_date, to_date)
       VALUES ($1,$2,'BACKTEST',$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (robot_id, period, source) DO NOTHING`,
      [id, period, ret, dd, trades, win, r.lot, from, r.to]
    );
  }
}

if (process.argv.includes('--demo')) {
  const rb = Object.fromEntries((await query('SELECT id, slug, price_cents FROM robots')).map((r) => [r.slug, r]));
  const names = ['Klient Shembull A', 'Klient Shembull B', 'Klient Shembull C', 'Klient Shembull D', 'Klient Shembull E', 'Klient Shembull F', 'Klient Shembull G', 'Klient Shembull H'];
  const plan = [
    ['gg-scalper-al', 'POK', 'PAID', 'PENDING', 0], ['gg-bot-10', 'CRYPTO', 'PAID', 'IN_PROGRESS', 0],
    ['gg-bot-free', 'FREE', 'PAID', 'PENDING', 0], ['gg-bot-4', 'POK', 'PENDING', 'PENDING', 0],
    ['gg-scalper-al', 'CRYPTO', 'PAID', 'DONE', 1], ['gg-bot-10', 'POK', 'PAID', 'DONE', 3],
    ['gg-scalper-al', 'POK', 'PAID', 'DONE', 6], ['gg-bot-4', 'CRYPTO', 'PAID', 'DONE', 12],
  ];
  for (let i = 0; i < plan.length; i++) {
    const [slug, method, pay, inst, daysAgo] = plan[i];
    const r = rb[slug];
    const created = new Date(Date.now() - daysAgo * 86400000 - (i + 1) * 3600000);
    const [o] = await query(
      `INSERT INTO orders (robot_id, customer_name, customer_email, customer_telegram, mt5_id, amount_cents, payment_method, payment_status, paid_at, install_status, installed_at, telegram_token, is_sample, notes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE,'SHEMBULL — fshije para se të nisësh',$13,$13) RETURNING id`,
      [r.id, names[i], `shembull${i + 1}@example.com`, `@shembull_${i + 1}`, method === 'FREE' ? '51234567' : null, r.price_cents, method, pay,
       pay === 'PAID' ? created : null, inst, inst === 'DONE' ? created : null, crypto.randomBytes(12).toString('hex'), created]
    );
    await query(`INSERT INTO order_events (order_id, type, message, created_at) VALUES ($1,'CREATED','Porosi shembull',$2)`, [o.id, created]);
  }
  console.log('U shtuan porosi SHEMBULL. Fshiji nga paneli → Porositë → "Fshi shembujt".');
}

console.log('Gati. Hyr te /admin/login me', email);
await close();
