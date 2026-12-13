// Boti i Telegramit: lidh klientin me supportin (një temë për çdo porosi në grupin e supportit).
// Tokeni i botit mbahet VETËM në Vercel: TELEGRAM_BOT_TOKEN. Asgjë tjetër nuk duhet vendosur me dorë.
import 'server-only';
import { createHash } from 'crypto';
import { one, q } from './db';
import { getSettings, setSetting } from './settings';
import { logEvent } from './orders';
import { siteUrl as canonicalSite } from './site';

const API = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org';

export function botToken() { return (process.env.TELEGRAM_BOT_TOKEN || '').trim(); }
export function tgEnabled() { return !!botToken(); }

/** Sekreti që Telegrami e dërgon në çdo thirrje të webhook-ut (që askush tjetër të mos e thërrasë). */
export function webhookSecret() {
  return createHash('sha256').update('gg-tg:' + botToken() + ':' + (process.env.SESSION_SECRET || '')).digest('hex').slice(0, 48);
}

export async function tg<T = any>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
  const t = botToken();
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN mungon në Vercel');
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const r = await fetch(`${API}/bot${t}/${method}`, {
    method: 'POST',
    headers: isForm ? undefined : { 'Content-Type': 'application/json' },
    body: isForm ? (body as FormData) : JSON.stringify(body),
    cache: 'no-store',
  });
  const d = await r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
  if (!d.ok) throw new Error(`Telegram ${method}: ${d.description || 'gabim'}`);
  return d.result as T;
}

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function botUsername() {
  const env = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
  if (env) return env;
  const st = await getSettings();
  return (st.tg_bot_username || '').trim();
}

export async function botStartUrl(token: string) {
  const u = await botUsername();
  return u ? `https://t.me/${u}?start=${token}` : null;
}

type O = {
  id: number; number: number; customer_name: string; customer_email: string; customer_telegram: string; mt5_id: string | null;
  amount_cents: number; payment_method: string; payment_status: string; install_status: string; crypto_network: string | null; crypto_amount: string | null;
  telegram_chat_id: string | null; telegram_topic_id: string | null; telegram_topic_chat: string | null; robot_name: string;
};
const SELECT_O = `SELECT o.id, o.number, o.customer_name, o.customer_email, o.customer_telegram, o.mt5_id, o.amount_cents, o.payment_method, o.payment_status,
  o.install_status, o.crypto_network, o.crypto_amount, o.telegram_chat_id, o.telegram_topic_id, o.telegram_topic_chat, r.name AS robot_name
  FROM orders o JOIN robots r ON r.id = o.robot_id`;
export const getOrder = (id: number) => one<O>(`${SELECT_O} WHERE o.id = $1`, [id]);

const PAY: Record<string, string> = { PENDING: '🟡 Në pritje', PAID: '🟢 Paguar', CANCELLED: '⚪ Anuluar', REFUNDED: '⚪ Rimbursuar' };
const INST: Record<string, string> = { PENDING: 'Në pritje', IN_PROGRESS: 'Në proces', DONE: '✅ Instaluar' };
const eur = (c: number) => (c ? '€' + (c / 100).toLocaleString('de-DE') : 'Falas');

export function summary(o: O, site: string) {
  const method = o.payment_method === 'CRYPTO' ? `USDT ${o.crypto_network || ''} · ${Number(o.crypto_amount || 0)} USDT` : o.payment_method;
  return [
    `🧾 <b>Porosia #GG-${o.number}</b> · ${esc(o.robot_name)}`,
    `👤 ${esc(o.customer_name)} · ${esc(o.customer_telegram)}`,
    `✉️ ${esc(o.customer_email)}${o.mt5_id ? ` · MT5 ${esc(o.mt5_id)}` : ''}`,
    `💶 ${eur(o.amount_cents)} · ${esc(method)}`,
    `Pagesa: ${PAY[o.payment_status] || o.payment_status} · Instalimi: ${INST[o.install_status] || o.install_status}`,
    o.telegram_chat_id ? '💬 Klienti është lidhur me botin. Shkruani këtu dhe mesazhi i shkon klientit.' : '⏳ Klienti ende s\'ka hapur botin.',
    site ? `\n<a href="${esc(site)}/admin/orders/${o.id}">Hape në panel →</a>` : '',
    '\nKomanda: /paguar · /instaluar · /info · mesazhet që nisin me // nuk i shkojnë klientit',
  ].join('\n');
}

/** Krijon (një herë) temën e porosisë në grupin e supportit. Kthen id-në e temës ose null. */
export async function ensureTopic(orderId: number): Promise<{ group: string; topic: string; created: boolean } | null> {
  if (!tgEnabled()) return null;
  const st = await getSettings();
  const group = st.tg_group_id;
  if (!group) return null;
  const o = await getOrder(orderId);
  if (!o) return null;
  if (o.telegram_topic_id && o.telegram_topic_chat === group) return { group, topic: o.telegram_topic_id, created: false };
  const name = `GG-${o.number} · ${o.customer_name} · ${o.robot_name}`.slice(0, 120);
  const t = await tg<{ message_thread_id: number }>('createForumTopic', { chat_id: group, name, icon_color: o.payment_status === 'PAID' ? 0x8EEE98 : 0xFFD67E });
  const topic = String(t.message_thread_id);
  await q('UPDATE orders SET telegram_topic_id = $2, telegram_topic_chat = $3 WHERE id = $1', [o.id, topic, group]);
  const m = await tg<{ message_id: number }>('sendMessage', { chat_id: group, message_thread_id: Number(topic), text: summary({ ...o, telegram_topic_id: topic }, canonicalSite()), parse_mode: 'HTML', disable_web_page_preview: true });
  try { await tg('pinChatMessage', { chat_id: group, message_id: m.message_id, disable_notification: true }); } catch { /* boti mund të mos ketë të drejtë pin */ }
  // fotot e pagesës që janë dërguar tashmë
  const proofs = await q<{ id: number }>('SELECT id FROM payment_proofs WHERE order_id = $1 ORDER BY created_at', [o.id]);
  for (const p of proofs) await sendProof(p.id, group, topic).catch(() => {});
  return { group, topic, created: true };
}

/** Dërgon një foto pagese në temën e porosisë (e krijon temën nëse s'ekziston). */
export async function sendProof(proofId: number, group?: string, topic?: string) {
  const p = await one<{ order_id: number; mime: string; data: Uint8Array }>('SELECT order_id, mime, data FROM payment_proofs WHERE id = $1', [proofId]);
  if (!p) return;
  if (!group || !topic) {
    const t = await ensureTopic(p.order_id);
    if (!t || t.created) return; // temë e re = fotot u dërguan gjatë krijimit
    group = t.group; topic = t.topic;
  }
  const fd = new FormData();
  fd.append('chat_id', group);
  fd.append('message_thread_id', topic);
  fd.append('caption', '📸 Foto e pagesës nga klienti');
  fd.append('photo', new Blob([Buffer.from(p.data)], { type: p.mime }), 'pagesa.jpg');
  await tg('sendPhoto', fd);
}

/** Njoftim te klienti dhe te tema e porosisë (nuk e prish asgjë nëse Telegrami s'është aktiv). */
export async function notifyOrder(orderId: number, customerText: string | null, staffText: string | null) {
  if (!tgEnabled()) return;
  try {
    const o = await getOrder(orderId);
    if (!o) return;
    if (customerText && o.telegram_chat_id) await tg('sendMessage', { chat_id: o.telegram_chat_id, text: customerText, parse_mode: 'HTML' });
    if (staffText) {
      const t = await ensureTopic(orderId);
      if (t) await tg('sendMessage', { chat_id: t.group, message_thread_id: Number(t.topic), text: staffText, parse_mode: 'HTML' });
    }
  } catch (e) {
    console.error('[telegram]', (e as Error).message);
  }
}

export async function onPaid(orderId: number, by: string) {
  const o = await getOrder(orderId);
  if (!o) return;
  await notifyOrder(orderId,
    `✅ <b>Pagesa u konfirmua!</b>\nPorosia #GG-${o.number} · ${esc(o.robot_name)}\n\nSupporti do të të shkruajë këtu për instalimin. Nëse e ke, na dërgo ID-në e llogarisë MT5.`,
    `🟢 Pagesa u shënua si e paguar nga ${esc(by)}.`);
  if (tgEnabled() && o.telegram_topic_id && o.telegram_topic_chat) {
    await tg('editForumTopic', { chat_id: o.telegram_topic_chat, message_thread_id: Number(o.telegram_topic_id), name: `✅ GG-${o.number} · ${o.customer_name} · ${o.robot_name}`.slice(0, 120) }).catch(() => {});
  }
}

export async function onInstalled(orderId: number, by: string) {
  const o = await getOrder(orderId);
  if (!o) return;
  await notifyOrder(orderId,
    `🎉 <b>Roboti ${esc(o.robot_name)} u instalua!</b>\nPorosia #GG-${o.number}. Nëse ke pyetje, shkruaj këtu në çdo kohë.`,
    `✅ Instalimi u shënua i përfunduar nga ${esc(by)}.`);
}

export async function linkGroupCode() {
  const st = await getSettings();
  if (st.tg_link_code) return st.tg_link_code;
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  await setSetting('tg_link_code', code);
  return code;
}

/** Username-i i llogarisë së supportit (vendoset te paneli → Cilësimet). */
export async function supportUsername() {
  const st = await getSettings();
  return (st.support_tg || '').replace(/^@/, '').trim();
}

/** Linku që hap bisedën direkt me supportin, me mesazhin e parë të shkruar gati (kodi i porosisë). */
export function supportChatUrl(username: string, text: string) {
  return `https://t.me/${username}?text=${encodeURIComponent(text)}`;
}
