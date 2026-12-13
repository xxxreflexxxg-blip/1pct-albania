// Giveaways: pjesëmarrja, mbrojtja nga abuzimi dhe shorti i sigurt.
// Rregullat kryesore:
//  - një pjesëmarrje për email dhe një për Telegram në çdo giveaway (kontroll në server + UNIQUE në databazë)
//  - çdo pjesëmarrës i vlefshëm ka të njëjtën shans (një biletë secili)
//  - fituesi zgjidhet në server me crypto.randomInt (CSPRNG, pa anim), brenda një transaksioni,
//    ruhet në databazë PARA animacionit dhe nuk ndryshon kurrë (trigger në databazë)
import 'server-only';
import crypto from 'node:crypto';
import { one, q, tx, txOne, type Tx } from './db';
import { hashId } from './crypto-box';

export type GStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'CLOSED' | 'COMPLETED' | 'ARCHIVED';
export type Giveaway = {
  id: number; slug: string; title: string; prize_name: string; prize_description: string; prize_value_cents: number; currency: string;
  rules: string; privacy_notice: string; status: GStatus; published: boolean; starts_at: string | null; ends_at: string | null;
  show_countdown: boolean; require_email_verification: boolean; claim_days: number; next_ticket: number; banner_mime: string | null; banner_v: number;
  closed_at: string | null; completed_at: string | null; archived_at: string | null; created_at: string; updated_at: string;
};
export const G_COLS = `g.id, g.slug, g.title, g.prize_name, g.prize_description, g.prize_value_cents, g.currency, g.rules, g.privacy_notice, g.status, g.published,
  g.starts_at, g.ends_at, g.show_countdown, g.require_email_verification, g.claim_days, g.next_ticket, g.banner_mime, g.banner_v,
  g.closed_at, g.completed_at, g.archived_at, g.created_at, g.updated_at`;

/* ---------- JSON nga databaza: disa drivera e kthejnë si tekst ---------- */
export function json<T>(v: unknown, fallback: T): T {
  let x = v;
  for (let i = 0; i < 2 && typeof x === 'string'; i++) { try { x = JSON.parse(x); } catch { return fallback; } }
  return (x ?? fallback) as T;
}

/* ---------- formatim dhe privatësi ---------- */
export const ticketStr = (n: number) => '#' + String(n).padStart(6, '0');
export const firstName = (full: string) => (full.trim().split(/\s+/)[0] || '').slice(0, 40);
export function maskTelegram(tg: string) {
  const u = tg.replace(/^@/, '');
  if (u.length <= 3) return '@' + u[0] + '***';
  return '@' + u.slice(0, 2) + '*'.repeat(Math.min(6, Math.max(3, u.length - 3))) + u.slice(-1);
}
export const money = (cents: number, cur = 'EUR') => new Intl.NumberFormat('en-IE', { style: 'currency', currency: cur, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
export const bannerUrl = (g: Pick<Giveaway, 'id' | 'banner_mime' | 'banner_v'>) => (g.banner_mime ? `/api/giveaways/banner/${g.id}?v=${g.banner_v}` : null);

/* ---------- normalizimi (dublikatat pa dallim shkronjash) ---------- */
export function normalizeEmail(raw: string): { email: string; norm: string; alias: boolean } | null {
  const email = raw.trim().replace(/\s+/g, '');
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return null;
  let [local, domain] = email.toLowerCase().split('@') as [string, string];
  if (domain === 'googlemail.com') domain = 'gmail.com';
  const before = local;
  local = local.split('+')[0];                     // emri+cdo@... = i njëjti email
  if (domain === 'gmail.com') local = local.replace(/\./g, ''); // Gmail i shpërfill pikat
  if (!local) return null;
  return { email, norm: `${local}@${domain}`, alias: before !== local };
}
export function normalizeTelegram(raw: string): { tg: string; norm: string } | null {
  let u = raw.trim().replace(/^https?:\/\/(www\.)?(t|telegram)\.me\//i, '').replace(/^@+/, '').split(/[/?#]/)[0];
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) || /__/.test(u) || u.endsWith('_')) return null;
  return { tg: '@' + u, norm: u.toLowerCase() };
}
const DISPOSABLE = new Set(('mailinator.com guerrillamail.com 10minutemail.com tempmail.com temp-mail.org yopmail.com trashmail.com getnada.com ' +
  'sharklasers.com dispostable.com maildrop.cc throwawaymail.com fakeinbox.com mintemail.com emailondeck.com moakt.com tempmailo.com ' +
  'mohmal.com burnermail.io spamgourmet.com mailnesia.com tempr.email discard.email 1secmail.com tmpmail.org').split(' '));

/* ---------- gjendja efektive (datat e fillimit/mbarimit) ---------- */
export type Phase = 'DRAFT' | 'UPCOMING' | 'OPEN' | 'PAUSED' | 'CLOSED' | 'COMPLETED' | 'ARCHIVED';
export function phaseOf(g: Pick<Giveaway, 'status' | 'starts_at' | 'ends_at'>, now = Date.now()): Phase {
  if (g.status === 'DRAFT') return 'DRAFT';
  if (g.status === 'COMPLETED' || g.status === 'ARCHIVED' || g.status === 'CLOSED') return g.status;
  if (g.ends_at && new Date(g.ends_at).getTime() <= now) return 'CLOSED';
  if (g.status === 'PAUSED') return 'PAUSED';
  if (g.starts_at && new Date(g.starts_at).getTime() > now) return 'UPCOMING';
  return 'OPEN';
}

export async function audit(t: Tx | null, giveawayId: number | null, action: string, detail: Record<string, unknown> = {}, userId: number | null = null, entryId: number | null = null) {
  const sql = 'INSERT INTO giveaway_audit (giveaway_id, entry_id, user_id, action, detail) VALUES ($1,$2,$3,$4,$5::text::jsonb)';
  const p = [giveawayId, entryId, userId, action, JSON.stringify(detail)];
  if (t) await t.query(sql, p); else await q(sql, p);
}

/* ---------- CAPTCHA (proof-of-work i nënshkruar, + Cloudflare Turnstile nëse është konfiguruar) ---------- */
const POW_BITS = 16;
const secret = () => crypto.createHash('sha256').update('giveaway-captcha:' + (process.env.SESSION_SECRET || 'dev')).digest();
export function turnstileSiteKey() { return process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : null; }
export function issueChallenge(giveawayId: number) {
  const body = Buffer.from(JSON.stringify({ n: crypto.randomBytes(12).toString('base64url'), g: giveawayId, t: Date.now(), d: POW_BITS })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return { challenge: `${body}.${sig}`, bits: POW_BITS };
}
const zeroBits = (h: Buffer) => { let n = 0; for (const b of h) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; };
/** Kontrollon sfidën: e nënshkruar nga ne, për këtë giveaway, jo e vjetër, e zgjidhur, e papërdorur. Kthen moshën në ms. */
export async function checkChallenge(challenge: string, solution: string, giveawayId: number): Promise<{ ok: true; ageMs: number } | { ok: false }> {
  const [body, sig] = String(challenge || '').split('.');
  if (!body || !sig || !/^\d{1,12}$/.test(String(solution || ''))) return { ok: false };
  const good = crypto.createHmac('sha256', secret()).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== good.length || !crypto.timingSafeEqual(given, good)) return { ok: false };
  let c: { n: string; g: number; t: number; d: number };
  try { c = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return { ok: false }; }
  const age = Date.now() - c.t;
  if (c.g !== giveawayId || age < 0 || age > 30 * 60_000) return { ok: false };
  if (zeroBits(crypto.createHash('sha256').update(`${challenge}:${solution}`).digest()) < c.d) return { ok: false };
  const used = await q('INSERT INTO giveaway_challenges (nonce) VALUES ($1) ON CONFLICT DO NOTHING RETURNING nonce', [c.n]);
  if (!used.length) return { ok: false };
  return { ok: true, ageMs: age };
}
export async function checkTurnstile(token: string, ip: string) {
  if (!turnstileSiteKey()) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token, remoteip: ip }), signal: AbortSignal.timeout(8000) });
    return !!(await r.json()).success;
  } catch { return false; }
}

/* ---------- kufiri i kërkesave (për IP, i hash-uar). Nuk bllokon familjet/zyrat: kufijtë janë të gjerë. ---------- */
export async function rateLimited(ip: string, kind: 'enter' | 'challenge', perTenMin: number, perDay: number) {
  const ipHash = hashId('gw-ip:' + ip);
  const r = await one<{ m: number; d: number }>(`SELECT count(*) FILTER (WHERE created_at > now() - interval '10 minutes')::int AS m, count(*)::int AS d
     FROM giveaway_hits WHERE ip_hash = $1 AND kind = $2 AND created_at > now() - interval '1 day'`, [ipHash, kind]);
  if ((r?.m ?? 0) >= perTenMin || (r?.d ?? 0) >= perDay) return true;
  await q('INSERT INTO giveaway_hits (ip_hash, kind) VALUES ($1,$2)', [ipHash, kind]);
  return false;
}

/* ---------- pjesëmarrja ---------- */
export type EnterInput = { slug: string; name: string; email: string; telegram: string; agree: boolean; ip: string; ua: string; challengeAgeMs: number; honeypot: string };
export type EnterResult =
  | { ok: true; ticket: string; pending: boolean; giveawayId: number; entryId: number; verifyToken: string | null; title: string; email: string; name: string }
  | { ok: false; code: 'NOT_FOUND' | 'CLOSED' | 'NOT_STARTED' | 'PAUSED' | 'INVALID' | 'DUP_EMAIL' | 'DUP_TELEGRAM'; field?: string; message: string };

export async function enterGiveaway(i: EnterInput): Promise<EnterResult> {
  const name = i.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name) || /[<>{}]|https?:/i.test(name)) return { ok: false, code: 'INVALID', field: 'name', message: 'Please enter your full name.' };
  const em = normalizeEmail(i.email);
  if (!em) return { ok: false, code: 'INVALID', field: 'email', message: 'Please enter a valid email address.' };
  const tg = normalizeTelegram(i.telegram);
  if (!tg) return { ok: false, code: 'INVALID', field: 'telegram', message: 'Enter a valid Telegram username, e.g. @username (5–32 letters, numbers or _).' };
  if (!i.agree) return { ok: false, code: 'INVALID', field: 'agree', message: 'Please accept the giveaway rules and privacy notice.' };

  // sinjale dyshimi: shënohen për shqyrtim, nuk bllokojnë (p.sh. disa persona në të njëjtin rrjet)
  const flags: string[] = [];
  let score = 0;
  const flag = (f: string, p: number) => { flags.push(f); score += p; };
  const domain = em.norm.split('@')[1];
  if (DISPOSABLE.has(domain)) flag('DISPOSABLE_EMAIL', 40);
  if (em.alias) flag('EMAIL_ALIAS', 10);
  if (i.challengeAgeMs < 4000) flag('FAST_FORM', 30);
  if (!i.ua || /headless|phantom|puppeteer|playwright|selenium|curl|wget|python|bot\b/i.test(i.ua)) flag('AUTOMATION_UA', 50);
  if (i.honeypot) flag('HONEYPOT', 80);
  const ipHash = hashId('gw-ip:' + i.ip);

  try {
    return await tx(async (t) => {
      const g = await txOne<Giveaway>(t, `SELECT ${G_COLS} FROM giveaways g WHERE g.slug = $1 FOR UPDATE`, [i.slug]);
      if (!g || !g.published || g.status === 'DRAFT') return { ok: false, code: 'NOT_FOUND', message: 'This giveaway does not exist.' } as EnterResult;
      const ph = phaseOf(g);
      if (ph === 'UPCOMING') return { ok: false, code: 'NOT_STARTED', message: 'Registrations have not opened yet.' } as EnterResult;
      if (ph === 'PAUSED') return { ok: false, code: 'PAUSED', message: 'Registrations are paused at the moment. Please try again later.' } as EnterResult;
      if (ph !== 'OPEN') return { ok: false, code: 'CLOSED', message: 'Registrations for this giveaway are closed.' } as EnterResult;

      const dup = await txOne<{ e: boolean; t: boolean }>(t, `SELECT bool_or(email_norm = $2) AS e, bool_or(telegram_norm = $3) AS t FROM giveaway_entries WHERE giveaway_id = $1 AND (email_norm = $2 OR telegram_norm = $3)`, [g.id, em.norm, tg.norm]);
      if (dup?.e) return { ok: false, code: 'DUP_EMAIL', field: 'email', message: 'This email address is already entered in this giveaway.' } as EnterResult;
      if (dup?.t) return { ok: false, code: 'DUP_TELEGRAM', field: 'telegram', message: 'This Telegram username is already entered in this giveaway.' } as EnterResult;

      const sameIp = await txOne<{ n: number; burst: number }>(t, `SELECT count(*)::int AS n, count(*) FILTER (WHERE created_at > now() - interval '2 minutes')::int AS burst FROM giveaway_entries WHERE giveaway_id = $1 AND ip_hash = $2`, [g.id, ipHash]);
      if ((sameIp?.n ?? 0) >= 2) flag('SHARED_IP', 15);
      if ((sameIp?.burst ?? 0) >= 3) flag('BURST', 30);

      const tk = await txOne<{ ticket: number }>(t, 'UPDATE giveaways SET next_ticket = next_ticket + 1 WHERE id = $1 RETURNING next_ticket - 1 AS ticket', [g.id]);
      const pending = g.require_email_verification;
      const token = pending ? crypto.randomBytes(24).toString('base64url') : null;
      const e = await txOne<{ id: number }>(t, `INSERT INTO giveaway_entries (giveaway_id, ticket, full_name, email, email_norm, telegram, telegram_norm, status, verify_token_hash, verified_at, ip_hash, user_agent, risk_score, risk_flags, consent_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::text::jsonb, now()) RETURNING id`,
        [g.id, tk!.ticket, name, em.email, em.norm, tg.tg, tg.norm, pending ? 'PENDING_VERIFICATION' : 'ACTIVE', token ? sha(token) : null, pending ? null : new Date().toISOString(),
          ipHash, i.ua.slice(0, 300), score, JSON.stringify(flags)]);
      if (score > 0) await audit(t, g.id, 'ENTRY_FLAGGED', { flags, score }, null, e!.id);
      return { ok: true, ticket: ticketStr(tk!.ticket), pending, giveawayId: g.id, entryId: e!.id, verifyToken: token, title: g.title, email: em.email, name } as EnterResult;
    });
  } catch (err) {
    // garancia e fundit: UNIQUE në databazë (p.sh. dy dërgime njëkohësisht)
    const m = String((err as Error).message || '');
    if (/telegram_norm/.test(m)) return { ok: false, code: 'DUP_TELEGRAM', field: 'telegram', message: 'This Telegram username is already entered in this giveaway.' };
    if (/email_norm|duplicate key|unique/i.test(m)) return { ok: false, code: 'DUP_EMAIL', field: 'email', message: 'This email address is already entered in this giveaway.' };
    throw err;
  }
}
export const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export async function verifyEntry(token: string): Promise<{ ok: boolean; slug?: string; ticket?: string; late?: boolean }> {
  if (!/^[\w-]{20,64}$/.test(token)) return { ok: false };
  return tx(async (t) => {
    const e = await txOne<{ id: number; giveaway_id: number; ticket: number; status: string }>(t, 'SELECT id, giveaway_id, ticket, status FROM giveaway_entries WHERE verify_token_hash = $1 FOR UPDATE', [sha(token)]);
    if (!e) return { ok: false };
    const g = await txOne<Giveaway>(t, `SELECT ${G_COLS} FROM giveaways g WHERE g.id = $1 FOR UPDATE`, [e.giveaway_id]);
    if (!g) return { ok: false };
    if (e.status === 'PENDING_VERIFICATION') {
      // konfirmimi vlen vetëm para mbylljes së regjistrimeve (lista ngrihet në short)
      if (['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(phaseOf(g))) return { ok: false, slug: g.slug, late: true };
      await t.query(`UPDATE giveaway_entries SET status = 'ACTIVE', verified_at = now() WHERE id = $1`, [e.id]);
    }
    return { ok: true, slug: g.slug, ticket: ticketStr(e.ticket) };
  });
}

/* ---------- dhuratat ---------- */
export type Prize = { id: number; name: string; quantity: number; value_cents: number | null; sort_order: number };
export async function prizesOf(giveawayId: number) {
  return q<Prize>('SELECT id, name, quantity, value_cents, sort_order FROM giveaway_prizes WHERE giveaway_id = $1 ORDER BY sort_order, id', [giveawayId]);
}
export const totalWinners = (ps: Pick<Prize, 'quantity'>[]) => ps.reduce((n, p) => n + p.quantity, 0);
/** "500$ CASH, 2× PS5, iPhone" */
export const prizesLabel = (ps: Pick<Prize, 'name' | 'quantity'>[]) => ps.map((p) => (p.quantity > 1 ? `${p.quantity}× ${p.name}` : p.name)).join(', ');

/* ---------- shorti ---------- */
export type DrawRow = { id: number; giveaway_id: number; round: number; slot: number; prize_id: number | null; entry_id: number; ticket: number; eligible_count: number; random_index: number; eligible_sha256: string; rng: string;
  status: 'WINNER' | 'VOID'; void_cause: string | null; void_reason: string | null; voided_at: string | null; claim_status: 'UNCLAIMED' | 'CLAIMED' | 'DELIVERED'; claimed_at: string | null; delivered_at: string | null; drawn_at: string; drawn_by: number | null };

async function eligibleList(t: Tx, giveawayId: number) {
  // pjesëmarrësit aktivë që nuk kanë fituar (as fituesit e anuluar) në këtë giveaway, sipas biletës
  return (await t.query(`SELECT e.id, e.ticket FROM giveaway_entries e
      WHERE e.giveaway_id = $1 AND e.status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM giveaway_draws d WHERE d.giveaway_id = $1 AND d.entry_id = e.id)
      ORDER BY e.ticket`, [giveawayId])) as { id: number; ticket: number }[];
}
export async function eligibleCount(giveawayId: number) {
  const r = await one<{ n: number }>(`SELECT count(*)::int AS n FROM giveaway_entries e WHERE e.giveaway_id = $1 AND e.status = 'ACTIVE'
      AND NOT EXISTS (SELECT 1 FROM giveaway_draws d WHERE d.giveaway_id = $1 AND d.entry_id = e.id)`, [giveawayId]);
  return r?.n ?? 0;
}

/**
 * Zgjedh fituesit për vendet e dhëna. Lista ngrihet një herë; për çdo vend zgjidhet me crypto.randomInt
 * një biletë nga ata që mbeten (pa përsëritje), pra çdo pjesëmarrës ka të njëjtin shans dhe fiton maksimumi një dhuratë.
 */
async function pickSlots(t: Tx, giveawayId: number, userId: number, slots: { slot: number; prizeId: number }[]) {
  const list = await eligibleList(t, giveawayId);
  if (!list.length || !slots.length) return 0;
  const ids = list.map((x) => x.id);
  const fingerprint = sha(list.map((x) => `${x.ticket}:${x.id}`).join(','));
  const round = (await txOne<{ r: number }>(t, 'SELECT COALESCE(max(round), 0)::int + 1 AS r FROM giveaway_draws WHERE giveaway_id = $1', [giveawayId]))!.r;
  const pool = [...list];
  let n = 0;
  for (const s of slots) {
    if (!pool.length) break;
    const idx = crypto.randomInt(pool.length); // CSPRNG, shpërndarje e barabartë (pa anim modulo)
    const w = pool.splice(idx, 1)[0];
    const d = await txOne<{ id: number }>(t, `INSERT INTO giveaway_draws (giveaway_id, round, slot, prize_id, entry_id, ticket, eligible_count, eligible_ids, eligible_sha256, random_index, rng, drawn_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text::jsonb,$9,$10,'node:crypto.randomInt (pa përsëritje)',$11) RETURNING id`,
      [giveawayId, round, s.slot, s.prizeId, w.id, w.ticket, list.length, JSON.stringify(ids), fingerprint, idx, userId]);
    await audit(t, giveawayId, 'DRAW', { round, slot: s.slot, prize_id: s.prizeId, draw_id: d!.id, ticket: w.ticket, eligible: list.length, remaining: pool.length + 1, random_index: idx, eligible_sha256: fingerprint }, userId, w.id);
    n++;
  }
  return n;
}

export type DrawOutcome = { ok: true; winners: number; already: boolean } | { ok: false; code: 'NOT_FOUND' | 'DRAFT' | 'EMPTY' | 'ARCHIVED' | 'NO_PRIZES'; message: string };
/** Mbyll regjistrimet, ngrin listën dhe zgjedh fituesit e të gjitha dhuratave. Idempotent: nëse shorti është bërë, nuk bën asgjë. */
export async function drawWinner(giveawayId: number, userId: number): Promise<DrawOutcome> {
  try {
    return await tx(async (t) => {
      const g = await txOne<Giveaway>(t, `SELECT ${G_COLS} FROM giveaways g WHERE g.id = $1 FOR UPDATE`, [giveawayId]);
      if (!g) return { ok: false, code: 'NOT_FOUND', message: 'Giveaway nuk u gjet.' } as DrawOutcome;
      const cur = await txOne<{ n: number }>(t, `SELECT count(*)::int AS n FROM giveaway_draws WHERE giveaway_id = $1`, [giveawayId]);
      if (cur!.n > 0) return { ok: true, winners: cur!.n, already: true } as DrawOutcome;
      if (g.status === 'DRAFT') return { ok: false, code: 'DRAFT', message: 'Giveaway është ende draft.' } as DrawOutcome;
      if (g.status === 'ARCHIVED') return { ok: false, code: 'ARCHIVED', message: 'Giveaway është i arkivuar.' } as DrawOutcome;
      const prizes = (await t.query('SELECT id, quantity FROM giveaway_prizes WHERE giveaway_id = $1 ORDER BY sort_order, id', [giveawayId])) as { id: number; quantity: number }[];
      if (!prizes.length) return { ok: false, code: 'NO_PRIZES', message: 'Shto të paktën një dhuratë.' } as DrawOutcome;
      const slots: { slot: number; prizeId: number }[] = [];
      for (const p of prizes) for (let i = 0; i < p.quantity; i++) slots.push({ slot: slots.length + 1, prizeId: p.id });
      const n = await pickSlots(t, giveawayId, userId, slots);
      if (!n) return { ok: false, code: 'EMPTY', message: 'Nuk ka asnjë pjesëmarrës të vlefshëm. Shorti nuk u bë dhe asgjë nuk ndryshoi.' } as DrawOutcome;
      await t.query(`UPDATE giveaways SET status = 'COMPLETED', closed_at = COALESCE(closed_at, now()), completed_at = now(), updated_at = now() WHERE id = $1`, [giveawayId]);
      return { ok: true, winners: n, already: false } as DrawOutcome;
    });
  } catch (e) {
    // dy kërkesa njëkohësisht: indekset unike lejojnë vetëm një fitues për vend → shorti i parë mbetet
    if (/giveaway_slot_winner_uq|giveaway_draws_round_slot_uq|giveaway_entry_winner_uq|duplicate key/i.test(String((e as Error).message))) {
      const cur = await one<{ n: number }>(`SELECT count(*)::int AS n FROM giveaway_draws WHERE giveaway_id = $1 AND status = 'WINNER'`, [giveawayId]);
      if (cur?.n) return { ok: true, winners: cur.n, already: true };
    }
    throw e;
  }
}

export type RedrawOutcome = { ok: true } | { ok: false; message: string };
/** Short i ri për një vend: vetëm nëse fituesi u skualifikua ose nuk e mori dhuratën brenda afatit. Historia ruhet e plotë. */
export async function redraw(giveawayId: number, userId: number, slot: number, cause: 'DISQUALIFIED' | 'UNCLAIMED', reason: string): Promise<RedrawOutcome> {
  reason = reason.trim();
  if (reason.length < 5) return { ok: false, message: 'Shkruaj arsyen (të paktën 5 shkronja).' };
  if (!['DISQUALIFIED', 'UNCLAIMED'].includes(cause)) return { ok: false, message: 'Arsye e pavlefshme.' };
  return tx(async (t) => {
    const g = await txOne<Giveaway>(t, `SELECT ${G_COLS} FROM giveaways g WHERE g.id = $1 FOR UPDATE`, [giveawayId]);
    if (!g) return { ok: false, message: 'Giveaway nuk u gjet.' } as RedrawOutcome;
    const d = await txOne<DrawRow>(t, `SELECT * FROM giveaway_draws WHERE giveaway_id = $1 AND slot = $2 AND status = 'WINNER' FOR UPDATE`, [giveawayId, slot]);
    if (!d) return { ok: false, message: 'Nuk ka fitues për të zëvendësuar.' } as RedrawOutcome;
    if (cause === 'UNCLAIMED') {
      if (d.claim_status !== 'UNCLAIMED') return { ok: false, message: 'Fituesi e ka marrë dhuratën: nuk mund të bëhet short i ri për mosmarrje.' } as RedrawOutcome;
      const due = new Date(d.drawn_at).getTime() + g.claim_days * 86400_000;
      if (Date.now() < due) return { ok: false, message: `Afati i marrjes së dhuratës (${g.claim_days} ditë sipas rregullave) mbaron më ${new Date(due).toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })} (Dubai). Short i ri lejohet pas kësaj.` } as RedrawOutcome;
    } else {
      if (d.claim_status === 'DELIVERED') return { ok: false, message: 'Dhurata është dorëzuar tashmë.' } as RedrawOutcome;
      await t.query(`UPDATE giveaway_entries SET status = 'DISQUALIFIED', disqualified_at = now(), disqualified_by = $2, disqualify_reason = $3 WHERE id = $1`, [d.entry_id, userId, reason]);
      await audit(t, giveawayId, 'DISQUALIFY', { reason, winner: true, slot, round: d.round }, userId, d.entry_id);
    }
    if (!(await eligibleList(t, giveawayId)).length) throw new Error('NO_ELIGIBLE');
    await t.query(`UPDATE giveaway_draws SET status = 'VOID', void_cause = $2, void_reason = $3, voided_by = $4, voided_at = now() WHERE id = $1`, [d.id, cause, reason, userId]);
    await audit(t, giveawayId, 'DRAW_VOID', { round: d.round, slot, cause, reason }, userId, d.entry_id);
    await pickSlots(t, giveawayId, userId, [{ slot, prizeId: d.prize_id! }]);
    return { ok: true } as RedrawOutcome;
  }).catch((e) => {
    if (String(e.message) === 'NO_ELIGIBLE') return { ok: false, message: 'Nuk ka pjesëmarrës të tjerë të vlefshëm për short të ri. Asgjë nuk ndryshoi.' } as RedrawOutcome;
    throw e;
  });
}

/* ---------- të dhënat publike (pa email, pa emër të plotë) ---------- */
export type PublicWinner = { slot: number; prize: string; firstName: string; telegram: string; ticket: string; drawnAt: string; eligible: number };
export async function publicWinners(giveawayId: number): Promise<PublicWinner[]> {
  const rows = await q<{ slot: number; prize: string | null; full_name: string; telegram: string; ticket: number; drawn_at: string; eligible_count: number }>(
    `SELECT d.slot, p.name AS prize, e.full_name, e.telegram, d.ticket, d.drawn_at, d.eligible_count FROM giveaway_draws d JOIN giveaway_entries e ON e.id = d.entry_id
     LEFT JOIN giveaway_prizes p ON p.id = d.prize_id WHERE d.giveaway_id = $1 AND d.status = 'WINNER' ORDER BY d.slot`, [giveawayId]);
  return rows.map((r) => ({ slot: r.slot, prize: r.prize || '', firstName: firstName(r.full_name), telegram: maskTelegram(r.telegram), ticket: ticketStr(r.ticket), drawnAt: r.drawn_at, eligible: r.eligible_count }));
}
export async function participantCount(giveawayId: number) {
  return (await one<{ n: number }>(`SELECT count(*)::int AS n FROM giveaway_entries WHERE giveaway_id = $1 AND status = 'ACTIVE'`, [giveawayId]))?.n ?? 0;
}
export async function publicGiveaways() {
  const rows = await q<Giveaway & { participants: number }>(`SELECT ${G_COLS}, (SELECT count(*)::int FROM giveaway_entries e WHERE e.giveaway_id = g.id AND e.status = 'ACTIVE') AS participants
     FROM giveaways g WHERE g.published AND g.status <> 'DRAFT' ORDER BY COALESCE(g.completed_at, g.ends_at, g.created_at) DESC`);
  const active = rows.filter((g) => !['COMPLETED', 'ARCHIVED'].includes(g.status));
  const previous = rows.filter((g) => ['COMPLETED', 'ARCHIVED'].includes(g.status));
  const winners = new Map<number, PublicWinner[]>();
  for (const g of previous) winners.set(g.id, await publicWinners(g.id));
  const prizes = new Map<number, Prize[]>();
  for (const g of rows) prizes.set(g.id, await prizesOf(g.id));
  return { active, previous, winners, prizes };
}
export async function publicBySlug(slug: string) {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  return one<Giveaway>(`SELECT ${G_COLS} FROM giveaways g WHERE g.slug = $1 AND g.published AND g.status <> 'DRAFT'`, [slug]);
}
export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ë/g, 'e').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'giveaway';
}
