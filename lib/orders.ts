import 'server-only';
import crypto from 'node:crypto';
import { one, q } from './db';

export type OrderRow = {
  id: number; number: number; robot_id: number; robot_name: string; robot_slug: string;
  customer_name: string; customer_email: string; customer_telegram: string; mt5_id: string | null;
  amount_cents: number; currency: string; payment_method: string; payment_status: string; payment_ref: string | null;
  paid_at: string | null; install_status: string; installed_at: string | null;
  telegram_token: string; telegram_chat_id: string | null; telegram_topic_id: string | null; telegram_topic_chat: string | null;
  crypto_network: string | null; crypto_amount: string | null; crypto_address: string | null; tx_hash: string | null; proofs: number;
  whop_checkout_id: string | null; auto_cancelled: boolean; paid_by: string | null;
  assigned_to: number | null; assigned_name: string | null; notes: string | null; source: string; is_sample: boolean;
  created_at: string; updated_at: string;
};

export const ORDER_SELECT = `
  SELECT o.*, r.name AS robot_name, r.slug AS robot_slug, u.name AS assigned_name,
    (SELECT count(*)::int FROM payment_proofs pp WHERE pp.order_id = o.id) AS proofs
  FROM orders o JOIN robots r ON r.id = o.robot_id LEFT JOIN users u ON u.id = o.assigned_to`;

export async function logEvent(orderId: number, type: string, message: string | null, userId?: number | null) {
  await q('INSERT INTO order_events (order_id, user_id, type, message) VALUES ($1,$2,$3,$4)', [orderId, userId ?? null, type, message]);
}

export async function createOrder(input: {
  robotId?: number; robotSlug?: string; name: string; email: string; telegram: string; mt5Id?: string | null;
  method: 'POK' | 'CRYPTO' | 'FREE' | 'MANUAL' | 'WHOP'; ip?: string | null; source?: 'WEB' | 'MANUAL' | 'TELEGRAM'; userId?: number | null; notes?: string | null;
  crypto?: { network: string; amount: number; address: string } | null;
}) {
  const robot = input.robotId
    ? await one<{ id: number; price_cents: number; currency: string; active: boolean }>('SELECT id, price_cents, currency, active FROM robots WHERE id = $1', [input.robotId])
    : await one<{ id: number; price_cents: number; currency: string; active: boolean }>('SELECT id, price_cents, currency, active FROM robots WHERE slug = $1', [input.robotSlug]);
  if (!robot || !robot.active) throw new Error('Roboti nuk u gjet');
  const method = robot.price_cents === 0 ? 'FREE' : input.method;
  const token = crypto.randomBytes(12).toString('hex');
  const o = await one<{ id: number; number: number }>(
    `INSERT INTO orders (robot_id, customer_name, customer_email, customer_telegram, mt5_id, amount_cents, currency, payment_method, telegram_token, source, notes,
       crypto_network, crypto_amount, crypto_address, client_ip)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id, number`,
    [robot.id, input.name.trim(), input.email.trim().toLowerCase(), normTelegram(input.telegram), input.mt5Id || null,
     robot.price_cents, robot.currency, method, token, input.source || 'WEB', input.notes || null,
     method === 'CRYPTO' && input.crypto ? input.crypto.network : null, method === 'CRYPTO' && input.crypto ? input.crypto.amount : null,
     method === 'CRYPTO' && input.crypto ? input.crypto.address : null, input.ip || null]
  );
  await logEvent(o!.id, 'CREATED', input.source === 'MANUAL' ? 'Shtuar me dorë nga paneli' : 'Porosi nga faqja', input.userId);
  return { ...o!, token, method, price_cents: robot.price_cents };
}

export function normTelegram(t: string) {
  const s = t.trim().replace(/^https?:\/\/t\.me\//i, '');
  return s.startsWith('@') || /^\+?\d+$/.test(s) ? s : '@' + s;
}
