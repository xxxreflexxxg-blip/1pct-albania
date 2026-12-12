// Whop: një checkout për çdo porosi (me kodin e porosisë brenda), dhe konfirmim automatik nga webhook-u.
// Në Vercel: WHOP_API_KEY (çelësi i kompanisë) dhe WHOP_WEBHOOK_SECRET (nga Developer → Webhooks).
import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { one, q } from './db';
import { logEvent } from './orders';
import { onPaid } from './telegram';
import { fulfillOrder } from './accounts';

const API = process.env.WHOP_API_BASE || 'https://api.whop.com/api/v1';
export const whopEnabled = () => !!(process.env.WHOP_API_KEY || '').trim();
export const whopWebhookEnabled = () => !!(process.env.WHOP_WEBHOOK_SECRET || '').trim();

/** Nxjerr plan_xxx nga një ID ose nga një link checkout-i i Whop. */
export function parsePlanId(s: string | null | undefined) {
  const m = String(s || '').match(/plan_[A-Za-z0-9]+/);
  return m ? m[0] : null;
}

/** ID-ja e kompanisë në Whop (biz_…): nga paneli → Cilësimet ose WHOP_COMPANY_ID në Vercel. */
export async function whopCompanyId() {
  const env = (process.env.WHOP_COMPANY_ID || '').trim();
  if (env) return env;
  const { getSettings } = await import('./settings');
  return ((await getSettings()).whop_company_id || '').trim();
}

/** Plani: ose një variant/plan ekzistues (plan_…), ose çmimi i robotit direkt nga paneli. */
export type WhopPlan = { planId: string; companyId?: string } | { companyId: string; priceCents: number; currency: string; robotId: number; robotName: string; productId: string | null };

async function whopFetch(path: string, body: unknown) {
  const r = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Whop: ' + (d?.error?.message || d?.message || 'HTTP ' + r.status));
  return d;
}

/** Produkti i robotit në Whop: krijohet një herë (i fshehur nga dyqani) dhe ruhet te robotët. */
async function ensureProduct(companyId: string, robotId: number, robotName: string, productId: string | null) {
  if (productId) return productId;
  const d = await whopFetch('/products', { account_id: companyId, title: robotName.slice(0, 80), visibility: 'hidden' });
  const id = String(d.id || '');
  if (!id.startsWith('prod_')) throw new Error('Whop: produkti nuk u krijua');
  await q('UPDATE robots SET whop_product_id = $2 WHERE id = $1', [robotId, id]);
  return id;
}

export async function createCheckout(plan: WhopPlan, metadata: Record<string, string>, redirectUrl: string) {
  let body: Record<string, unknown>;
  if ('planId' in plan) {
    body = { mode: 'payment', variant_id: plan.planId, metadata, redirect_url: redirectUrl, ...(plan.companyId ? { account_id: plan.companyId } : {}) };
  } else {
    const productId = await ensureProduct(plan.companyId, plan.robotId, plan.robotName, plan.productId);
    body = {
      mode: 'payment', account_id: plan.companyId, metadata, redirect_url: redirectUrl,
      variant: {
        product_id: productId, billing_type: 'one_time', initial_price: plan.priceCents / 100, currency: plan.currency.toLowerCase(),
        release_method: 'buy_now', visibility: 'hidden', title: plan.robotName.slice(0, 80),
      },
    };
  }
  let d: any;
  try {
    d = await whopFetch('/checkout_configurations', body);
  } catch (e) {
    // produkti i ruajtur mund të jetë fshirë te Whop: krijo një të ri një herë
    if (!('planId' in plan) && plan.productId && /product/i.test((e as Error).message)) {
      await q('UPDATE robots SET whop_product_id = NULL WHERE id = $1', [plan.robotId]);
      return createCheckout({ ...plan, productId: null }, metadata, redirectUrl);
    }
    throw e;
  }
  if (!d.purchase_url) throw new Error('Whop: checkout pa link');
  return { id: String(d.id || ''), url: String(d.purchase_url) };
}

/** Standard Webhooks: HMAC-SHA256 mbi "id.timestamp.body", e koduar base64; maks. 5 min diferencë. */
export function verifyWhop(raw: string, h: Headers) {
  const secret = (process.env.WHOP_WEBHOOK_SECRET || '').trim();
  const id = h.get('webhook-id') || '', ts = h.get('webhook-timestamp') || '', sigs = h.get('webhook-signature') || '';
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const msg = `${id}.${ts}.${raw}`;
  const keys: Buffer[] = [Buffer.from(secret, 'utf8')];
  if (secret.startsWith('whsec_')) keys.push(Buffer.from(secret.slice(6), 'base64'));
  const expected = keys.map((k) => createHmac('sha256', k).update(msg).digest());
  return sigs.split(' ').some((part) => {
    const [ver, b64] = part.split(',');
    if (ver !== 'v1' || !b64) return false;
    const got = Buffer.from(b64, 'base64');
    return expected.some((e) => e.length === got.length && timingSafeEqual(e, got));
  });
}

type Pay = { id?: string; status?: string; variant?: { id?: string } | null; variant_id?: string; metadata?: Record<string, unknown> | null; plan?: { id?: string } | null; plan_id?: string;
  checkout_configuration?: { id?: string } | null; checkout_configuration_id?: string; total?: number | string; currency?: string };

export async function handleWhopPayment(p: Pay) {
  const md = (p.metadata || {}) as Record<string, string>;
  const ch = p.checkout_configuration?.id || p.checkout_configuration_id || '';
  const o = await one<{ id: number; payment_status: string; whop_plan_id: string | null; number: number }>(
    `SELECT o.id, o.payment_status, r.whop_plan_id, o.number FROM orders o JOIN robots r ON r.id = o.robot_id
     WHERE ($1 <> '' AND o.telegram_token = $1) OR ($2 <> '' AND o.whop_checkout_id = $2)
     ORDER BY (o.telegram_token = $1) DESC, o.created_at DESC LIMIT 1`,
    [String(md.order_key || ''), ch]);
  if (!o) {
    // pagesë në Whop që nuk lidhet me asnjë porosi nga faqja (p.sh. blerje direkte te Whop, pa pranimin e kushteve)
    await q(`INSERT INTO webhook_events (id, source, type, note) VALUES ($1,'whop','payment.unmatched',$2) ON CONFLICT (id) DO NOTHING`,
      ['unmatched_' + (p.id || Date.now()), JSON.stringify({ payment: p.id, plan: p.plan?.id || p.plan_id || p.variant?.id || null, total: p.total ?? null, currency: p.currency ?? null })]);
    return { ok: false, reason: 'porosia nuk u gjet' };
  }
  if (o.payment_status === 'PAID') return { ok: true, reason: 'tashmë e paguar' };
  const plan = p.plan?.id || p.plan_id || p.variant?.id || p.variant_id;
  if (plan && o.whop_plan_id && plan !== o.whop_plan_id) {
    await logEvent(o.id, 'NOTE', `⚠️ Whop: pagesë (${p.id}) për një plan tjetër (${plan}). Kontrolloje me dorë.`, null);
    return { ok: false, reason: 'plan tjetër' };
  }
  const upd = await one<{ id: number }>(
    `UPDATE orders SET payment_status = 'PAID', paid_at = now(), payment_ref = $2, paid_by = 'WHOP', auto_cancelled = FALSE, updated_at = now()
     WHERE id = $1 AND payment_status <> 'PAID' RETURNING id`, [o.id, p.id || null]);
  if (upd) {
    await logEvent(o.id, 'PAID', `Konfirmuar automatikisht nga Whop (${p.id || 'pagesë'})`, null);
    const acc = await one('SELECT 1 FROM terms_acceptances WHERE order_id = $1', [o.id]);
    if (!acc) await logEvent(o.id, 'NOTE', '⚠️ Pagesa erdhi, por porosia nuk ka pranim të kushteve të shërbimit.', null);
    await fulfillOrder(o.id).catch((e) => console.error('[fulfill]', e.message));
    await onPaid(o.id, 'Whop (automatikisht)').catch(() => {});
  }
  return { ok: true };
}

/** Pagesë e dështuar në Whop: shënohet te porosia (klienti e sheh te historia), porosia mbetet e hapur për një provë tjetër. */
export async function handleWhopFailed(p: Pay) {
  const md = (p.metadata || {}) as Record<string, string>;
  const ch = p.checkout_configuration?.id || p.checkout_configuration_id || '';
  const o = await one<{ id: number }>(`UPDATE orders SET payment_failed_at = now(), updated_at = now()
     WHERE id = (SELECT id FROM orders WHERE (($1 <> '' AND telegram_token = $1) OR ($2 <> '' AND whop_checkout_id = $2)) AND payment_status = 'PENDING' ORDER BY created_at DESC LIMIT 1)
     RETURNING id`, [String(md.order_key || ''), ch]);
  if (o) await logEvent(o.id, 'NOTE', `Whop: pagesa dështoi (${p.id || ''}). Porosia mbetet e hapur.`, null);
  return { ok: !!o };
}

/** Ruaj id-në e eventit që të mos përpunohet dy herë (Whop mund ta dërgojë më shumë se një herë). */
export async function firstTime(id: string, source: string, type: string) {
  const r = await one<{ id: string }>('INSERT INTO webhook_events (id, source, type) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING RETURNING id', [id, source, type]);
  return !!r;
}
