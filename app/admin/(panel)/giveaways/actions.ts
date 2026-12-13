'use server';
// Veprimet e administratorit për giveaways. Të gjitha kërkojnë owner-in (autorizimi ekzistues i panelit).
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/auth';
import { one, q, tx, txOne } from '@/lib/db';
import { audit, drawWinner, prizesLabel, redraw, slugify, type GStatus } from '@/lib/giveaways';

const num = (v: FormDataEntryValue | null) => Number(v);
const str = (fd: FormData, k: string, max = 5000) => String(fd.get(k) ?? '').trim().slice(0, max);
const back = (id: number | string, qs: string): never => redirect(`/admin/giveaways/${id}?${qs}`);
// fushat datetime-local janë në orën e Dubait (UTC+4, pa orë verore)
const dubai = (v: string) => (v ? new Date(`${v}:00+04:00`) : null);
const RESERVED = new Set(['verify', 'new', 'api', 'admin']);

function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 4).toString() === 'GIF8') return 'image/gif';
  return null;
}

export async function saveGiveaway(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('id')) || null;
  const where = id ? `/admin/giveaways/${id}?` : '/admin/giveaways/new?';
  const err = (e: string): never => redirect(`${where}err=${e}#edit`);
  const title = str(fd, 'title', 140);
  if (title.length < 3) err('title');
  // dhuratat: emri, sa fitues (×) dhe vlera opsionale
  const locked = id ? !!(await one('SELECT 1 FROM giveaway_draws WHERE giveaway_id = $1 LIMIT 1', [id])) : false;
  const names = locked ? (await q<{ name: string }>('SELECT name FROM giveaway_prizes WHERE giveaway_id = $1 ORDER BY sort_order, id', [id])).map((x) => x.name) : fd.getAll('p_name').map((v) => String(v).trim().slice(0, 140));
  const qtys = locked ? (await q<{ quantity: number }>('SELECT quantity FROM giveaway_prizes WHERE giveaway_id = $1 ORDER BY sort_order, id', [id])).map((x) => x.quantity) : fd.getAll('p_qty').map((v) => Math.round(Number(v) || 1));
  const pvals = locked ? (await q<{ v: number | null }>('SELECT value_cents AS v FROM giveaway_prizes WHERE giveaway_id = $1 ORDER BY sort_order, id', [id])).map((x) => (x.v == null ? '' : String(x.v / 100))) : fd.getAll('p_value').map((v) => String(v).trim().replace(',', '.'));
  const prizes: { name: string; quantity: number; value: number | null }[] = [];
  names.forEach((name, i) => {
    if (!name) return;
    const v = pvals[i] ? Math.round(Number(pvals[i]) * 100) : null;
    if (v != null && (!Number.isFinite(v) || v < 0 || v > 100_000_000)) err('value');
    prizes.push({ name, quantity: Math.min(1000, Math.max(1, qtys[i] || 1)), value: v });
  });
  if (!prizes.length) err('prize');
  if (prizes.length > 50 || prizes.reduce((n, p) => n + p.quantity, 0) > 1000) err('too_many');
  const prize = prizesLabel(prizes).slice(0, 140);
  const value = prizes.reduce((n, p) => n + (p.value ?? 0) * p.quantity, 0);
  let slug = slugify(str(fd, 'slug', 80) || title);
  if (RESERVED.has(slug)) slug += '-giveaway';
  const starts = dubai(str(fd, 'starts_at', 20)), ends = dubai(str(fd, 'ends_at', 20));
  if ((starts && isNaN(+starts)) || (ends && isNaN(+ends))) err('date');
  if (starts && ends && ends <= starts) err('dates');
  const claimDays = Math.min(365, Math.max(1, Math.round(num(fd.get('claim_days')) || 7)));
  const vals = [title, slug, prize, str(fd, 'prize_description', 4000), value, str(fd, 'rules', 12000), str(fd, 'privacy_notice', 6000), starts?.toISOString() ?? null, ends?.toISOString() ?? null,
    fd.get('show_countdown') === 'on', fd.get('require_email_verification') === 'on', claimDays];

  let banner: { buf: Buffer; mime: string } | null = null;
  const f = fd.get('banner');
  if (f && typeof f === 'object' && 'size' in f && f.size > 0) {
    if (f.size > 5 * 1024 * 1024) err('banner_size');
    const buf = Buffer.from(await f.arrayBuffer());
    const mime = sniff(buf);
    if (!mime) err('banner_type');
    banner = { buf, mime: mime! };
  }
  const clash = await one('SELECT id FROM giveaways WHERE slug = $1 AND id IS DISTINCT FROM $2', [slug, id]);
  if (clash) err('slug');

  let gid = id;
  if (id) {
    const before = await one<{ status: string }>('SELECT status FROM giveaways WHERE id = $1', [id]);
    if (!before) redirect('/admin/giveaways');
    await q(`UPDATE giveaways SET title=$2, slug=$3, prize_name=$4, prize_description=$5, prize_value_cents=$6, rules=$7, privacy_notice=$8, starts_at=$9, ends_at=$10,
        show_countdown=$11, require_email_verification=$12, claim_days=$13, updated_at=now() WHERE id=$1`, [id, ...vals]);
    await audit(null, id, 'EDIT', { title, slug, prize_name: prize, prize_value_cents: value, starts_at: vals[7], ends_at: vals[8], claim_days: claimDays }, s.uid);
  } else {
    const r = await one<{ id: number }>(`INSERT INTO giveaways (title, slug, prize_name, prize_description, prize_value_cents, rules, privacy_notice, starts_at, ends_at, show_countdown, require_email_verification, claim_days, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`, [...vals, s.uid]);
    gid = r!.id;
    await audit(null, gid, 'CREATE', { title, slug }, s.uid);
    if (fd.get('start_now') === 'on') {
      await q(`UPDATE giveaways SET status = 'ACTIVE', published = TRUE WHERE id = $1`, [gid]);
      await audit(null, gid, 'STATUS', { from: 'DRAFT', to: 'ACTIVE', published: true }, s.uid);
    }
  }
  // dhuratat ndryshojnë vetëm para shortit (pas shortit fituesit janë të lidhur me to)
  if (!locked) {
    await tx(async (t) => {
      await t.query('DELETE FROM giveaway_prizes WHERE giveaway_id = $1', [gid]);
      for (const [i, p] of prizes.entries()) await t.query('INSERT INTO giveaway_prizes (giveaway_id, name, quantity, value_cents, sort_order) VALUES ($1,$2,$3,$4,$5)', [gid, p.name, p.quantity, p.value, i]);
    });
  }
  if (banner) {
    await q('UPDATE giveaways SET banner = $2, banner_mime = $3, banner_v = banner_v + 1, updated_at = now() WHERE id = $1', [gid, banner.buf, banner.mime]);
    await audit(null, gid, 'BANNER', { mime: banner.mime, bytes: banner.buf.length }, s.uid);
  } else if (fd.get('remove_banner') === 'on') {
    await q('UPDATE giveaways SET banner = NULL, banner_mime = NULL, banner_v = banner_v + 1 WHERE id = $1', [gid]);
  }
  revalidatePath('/giveaways', 'layout');
  redirect(`/admin/giveaways/${gid}?ok=${id ? 'saved' : fd.get('start_now') === 'on' ? 'launched' : 'created'}`);
}

const TRANS: Record<string, [GStatus[], GStatus]> = {
  activate: [['DRAFT'], 'ACTIVE'], pause: [['ACTIVE'], 'PAUSED'], resume: [['PAUSED'], 'ACTIVE'],
  close: [['ACTIVE', 'PAUSED'], 'CLOSED'], reopen: [['CLOSED'], 'ACTIVE'], archive: [['DRAFT', 'CLOSED', 'COMPLETED'], 'ARCHIVED'],
};
export async function setGiveawayStatus(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('id')), act = str(fd, 'act', 20);
  const res = await tx(async (t) => {
    const g = await txOne<{ status: GStatus; closed_at: string | null }>(t, 'SELECT status, closed_at FROM giveaways WHERE id = $1 FOR UPDATE', [id]);
    if (!g) return 'notfound';
    const hasWinner = !!(await txOne(t, `SELECT 1 FROM giveaway_draws WHERE giveaway_id = $1 AND status = 'WINNER'`, [id]));
    let to: GStatus;
    if (act === 'unarchive') { if (g.status !== 'ARCHIVED') return 'state'; to = hasWinner ? 'COMPLETED' : g.closed_at ? 'CLOSED' : 'DRAFT'; }
    else {
      const tr = TRANS[act];
      if (!tr || !tr[0].includes(g.status)) return 'state';
      if (act === 'reopen' && hasWinner) return 'state';
      to = tr[1];
    }
    await t.query(`UPDATE giveaways SET status = $2, closed_at = CASE WHEN $2 = 'CLOSED' THEN now() WHEN $2 = 'ACTIVE' THEN NULL ELSE closed_at END,
        archived_at = CASE WHEN $2 = 'ARCHIVED' THEN now() ELSE NULL END, updated_at = now() WHERE id = $1`, [id, to]);
    await audit(t, id, 'STATUS', { from: g.status, to }, s.uid);
    return 'ok';
  });
  revalidatePath('/giveaways', 'layout');
  back(id, res === 'ok' ? 'ok=status' : 'err=state');
}

/** Një klik: publikohet dhe hapen regjistrimet. */
export async function launchGiveaway(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('id'));
  const r = await one<{ id: number }>(`UPDATE giveaways SET status = CASE WHEN status IN ('DRAFT','PAUSED') THEN 'ACTIVE' ELSE status END, published = TRUE, updated_at = now()
     WHERE id = $1 AND status IN ('DRAFT','ACTIVE','PAUSED') RETURNING id`, [id]);
  if (r) await audit(null, id, 'STATUS', { to: 'ACTIVE', published: true }, s.uid);
  revalidatePath('/giveaways', 'layout');
  back(id, r ? 'ok=launched' : 'err=state');
}

export async function togglePublish(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('id'));
  const r = await one<{ published: boolean }>('UPDATE giveaways SET published = NOT published, updated_at = now() WHERE id = $1 RETURNING published', [id]);
  if (r) await audit(null, id, r.published ? 'PUBLISH' : 'UNPUBLISH', {}, s.uid);
  revalidatePath('/giveaways', 'layout');
  back(id, `ok=${r?.published ? 'published' : 'unpublished'}`);
}

export async function disqualifyEntry(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('giveaway_id')), entry = num(fd.get('entry_id')), reason = str(fd, 'reason', 500);
  if (reason.length < 5) back(id, 'err=reason#participants');
  const winner = await one(`SELECT 1 FROM giveaway_draws WHERE entry_id = $1 AND status = 'WINNER'`, [entry]);
  if (winner) back(id, 'err=winnerdq#winner');
  const r = await one<{ id: number }>(`UPDATE giveaway_entries SET status = 'DISQUALIFIED', disqualified_at = now(), disqualified_by = $3, disqualify_reason = $4
     WHERE id = $1 AND giveaway_id = $2 AND status <> 'DISQUALIFIED' RETURNING id`, [entry, id, s.uid, reason]);
  if (r) await audit(null, id, 'DISQUALIFY', { reason }, s.uid, entry);
  back(id, 'ok=dq#participants');
}

export async function reinstateEntry(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('giveaway_id')), entry = num(fd.get('entry_id')), reason = str(fd, 'reason', 500) || 'Rikthyer nga administratori';
  // pas shortit lista është e ngrirë: rikthimi lejohet vetëm para shortit
  const g = await one<{ status: string }>('SELECT status FROM giveaways WHERE id = $1', [id]);
  if (!g || ['COMPLETED', 'ARCHIVED'].includes(g.status)) back(id, 'err=frozen#participants');
  const r = await one<{ id: number; verified_at: string | null }>(`UPDATE giveaway_entries SET status = CASE WHEN verified_at IS NULL AND verify_token_hash IS NOT NULL THEN 'PENDING_VERIFICATION' ELSE 'ACTIVE' END,
      disqualified_at = NULL, disqualified_by = NULL, disqualify_reason = NULL WHERE id = $1 AND giveaway_id = $2 AND status = 'DISQUALIFIED' RETURNING id, verified_at`, [entry, id]);
  if (r) await audit(null, id, 'REINSTATE', { reason }, s.uid, entry);
  back(id, 'ok=reinstated#participants');
}

// Shorti dhe shorti i ri kthejnë adresën e ekranit live; klienti e hap si faqe të re (pa të dhënat e panelit në memorie).
export async function pickWinner(fd: FormData): Promise<{ ok: boolean; url?: string; message?: string }> {
  const s = await requireOwner();
  const id = num(fd.get('id'));
  const r = await drawWinner(id, s.uid);
  revalidatePath('/giveaways', 'layout');
  if (!r.ok) return { ok: false, message: r.message };
  return { ok: true, url: `/admin/giveaways/${id}/live` };
}

export async function redrawWinner(fd: FormData): Promise<{ ok: boolean; url?: string; message?: string }> {
  const s = await requireOwner();
  const id = num(fd.get('id'));
  const r = await redraw(id, s.uid, num(fd.get('slot')), str(fd, 'cause', 20) as 'DISQUALIFIED' | 'UNCLAIMED', str(fd, 'reason', 500));
  revalidatePath('/giveaways', 'layout');
  if (!r.ok) return { ok: false, message: r.message };
  return { ok: true, url: `/admin/giveaways/${id}/live` };
}

export async function setClaim(fd: FormData) {
  const s = await requireOwner();
  const id = num(fd.get('id')), slot = num(fd.get('slot')), to = str(fd, 'to', 20);
  if (!['CLAIMED', 'DELIVERED'].includes(to)) back(id, 'err=state');
  const r = await one<{ round: number; entry_id: number }>(`UPDATE giveaway_draws SET claim_status = $3,
      claimed_at = COALESCE(claimed_at, now()), delivered_at = CASE WHEN $3 = 'DELIVERED' THEN now() ELSE delivered_at END
      WHERE giveaway_id = $1 AND slot = $2 AND status = 'WINNER' AND (claim_status = 'UNCLAIMED' OR ($3 = 'DELIVERED' AND claim_status = 'CLAIMED')) RETURNING round, entry_id`, [id, slot, to]);
  if (r) await audit(null, id, to === 'CLAIMED' ? 'PRIZE_CLAIMED' : 'PRIZE_DELIVERED', { round: r.round, slot }, s.uid, r.entry_id);
  back(id, 'ok=claim#winner');
}
