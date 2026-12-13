// Webhook-u i botit të Telegramit.
//  • Klienti: /start <kodi> (nga butoni në faqe) ose "GG-1108 email@..." → lidhet me porosinë.
//  • Mesazhet e klientit shkojnë te tema e porosisë në grupin e supportit, dhe anasjelltas.
//  • Në temë: /paguar, /instaluar, /info. Mesazhet që nisin me // mbeten vetëm për stafin.
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { one, q } from '@/lib/db';
import { logEvent } from '@/lib/orders';
import { getSettings, setSetting } from '@/lib/settings';
import { esc, ensureTopic, getOrder, onInstalled, onPaid, summary, tg, tgEnabled, webhookSecret } from '@/lib/telegram';
import { fulfillOrder, sendActivation, consumeToken } from '@/lib/accounts';
import { createCommissions, syncOrder } from '@/lib/aff/engine';
import { siteUrl as canonicalSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

type Msg = {
  message_id: number; message_thread_id?: number; text?: string; caption?: string;
  chat: { id: number; type: string; is_forum?: boolean; title?: string };
  from?: { id: number; is_bot?: boolean; first_name?: string; username?: string };
};

const ok = () => NextResponse.json({ ok: true });
const say = (chat: number | string, text: string, thread?: number) =>
  tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(thread ? { message_thread_id: thread } : {}) });

export async function POST(req: Request) {
  if (!tgEnabled() || req.headers.get('x-telegram-bot-api-secret-token') !== webhookSecret()) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const u = await req.json().catch(() => null);
  const m: Msg | undefined = u?.message;
  if (!m || !m.chat) return ok();
  try {
    if (m.chat.type === 'private') await onPrivate(m);
    else await onGroup(m);
  } catch (e) {
    console.error('[telegram webhook]', (e as Error).message);
  }
  return ok(); // gjithmonë 200, përndryshe Telegrami e përsërit pa fund
}

const HELP =
  'Përshëndetje! 👋 Ky është boti i supportit të <b>1% Albania</b>.\n\n' +
  'Për t\'u lidhur me supportin për porosinë tënde:\n' +
  '• shtyp butonin <b>"Hap Telegramin"</b> në faqen e pagesës, ose\n' +
  '• shkruaj këtu kodin e porosisë dhe email-in, p.sh.:\n<code>GG-1108 emri@gmail.com</code>';

async function linkCustomer(m: Msg, orderId: number) {
  const chat = String(m.chat.id);
  await q('UPDATE orders SET telegram_chat_id = $2, updated_at = now() WHERE id = $1', [orderId, chat]);
  const o = (await getOrder(orderId))!;
  const user = m.from?.username ? '@' + m.from.username : m.from?.first_name || '';
  await logEvent(orderId, 'TELEGRAM_LINKED', user ? 'Telegram: ' + user : null, null);
  const paid = o.payment_status === 'PAID';
  await say(chat,
    `✅ U lidhe me supportin!\n\n🧾 <b>Porosia #GG-${o.number}</b> · ${esc(o.robot_name)}\n` +
    `Pagesa: ${paid ? '🟢 e konfirmuar' : '🟡 në verifikim'}\n\n` +
    (paid ? 'Supporti do të të shkruajë këtu për instalimin.' : 'Sapo ta verifikojmë pagesën të njoftojmë këtu, dhe supporti vazhdon me instalimin.') +
    '\n\nMund të shkruash këtu çdo pyetje, ose të dërgosh foto (p.sh. foton e pagesës ose ID-në e MT5).');
  const t = await ensureTopic(orderId);
  if (t) await say(t.group, `🔗 Klienti u lidh me botin${user ? ' (' + esc(user) + ')' : ''}. Çdo mesazh që shkruani këtu i shkon atij.`, Number(t.topic));
  await deliverPendingActivation(orderId, chat, m.from?.username || null);
}

/** Klienti zgjodhi Telegramin për udhëzimet e llogarisë: pasi hap botin nga linku i porosisë, i dërgohet linku i aktivizimit. */
async function deliverPendingActivation(orderId: number, chat: string, username: string | null) {
  const o = await one<{ customer_id: number | null; delivery_method: string | null; payment_status: string }>('SELECT customer_id, delivery_method, payment_status FROM orders WHERE id = $1', [orderId]);
  if (!o || o.delivery_method !== 'TELEGRAM' || o.payment_status !== 'PAID') return;
  if (!o.customer_id) { await fulfillOrder(orderId).catch(() => {}); return; } // krijohet tani dhe dërgohet me chat-in e sapolidhur
  const c = await one<{ id: number; status: string; telegram_chat_id: string | null }>('SELECT id, status, telegram_chat_id FROM customers WHERE id = $1', [o.customer_id]);
  if (!c || c.status !== 'PENDING' || (c.telegram_chat_id && c.telegram_chat_id !== chat)) return;
  await q('UPDATE customers SET telegram_chat_id = $2, telegram_username = COALESCE($3, telegram_username) WHERE id = $1', [c.id, chat, username ? '@' + username : null]);
  await sendActivation(c.id, { force: 'TELEGRAM' }).catch((e) => console.error('[tg activation]', (e as Error).message));
}

/** /start c<token> nga paneli i llogarisë: lidh Telegramin me llogarinë (token njëpërdorimësh, 30 min). */
async function linkAccount(m: Msg, raw: string) {
  const chat = String(m.chat.id);
  const t = await consumeToken(raw, 'TGLINK');
  if (!t) return say(chat, 'Ky link ka skaduar ose është përdorur. Hap sërish llogarinë → "Connect Telegram". / This link has expired or was already used. Open your account → "Connect Telegram" again.');
  await q('UPDATE customers SET telegram_chat_id = $2, telegram_username = $3 WHERE id = $1', [t.customer_id, chat, m.from?.username ? '@' + m.from.username : null]);
  return say(chat, '✅ Telegrami u lidh me llogarinë tënde në 1% Albania. Këtu do të marrësh njoftimet dhe linket e sigurta. / Telegram is now connected to your 1% Albania account.');
}

async function onPrivate(m: Msg) {
  const text = (m.text || '').trim();
  const chat = String(m.chat.id);

  if (text.startsWith('/start')) {
    const code = text.split(/\s+/)[1] || '';
    if (/^[0-9a-f]{24}$/.test(code)) {
      const o = await one<{ id: number }>('SELECT id FROM orders WHERE telegram_token = $1', [code]);
      if (o) return linkCustomer(m, o.id);
    }
    if (/^c[A-Za-z0-9_-]{30,63}$/.test(code)) return linkAccount(m, code.slice(1));
    return say(chat, HELP);
  }

  // kodi + email-i i shkruar me dorë
  const num = text.match(/GG[-\s]?(\d{3,7})/i);
  if (num) {
    const email = text.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
    if (!email) return say(chat, `Shkruaj kodin <b>bashkë me email-in</b> që përdore te porosia, p.sh.:\n<code>GG-${num[1]} emri@gmail.com</code>`);
    const o = await one<{ id: number }>('SELECT id FROM orders WHERE number = $1 AND lower(customer_email) = $2', [Number(num[1]), email[0].toLowerCase()]);
    if (o) return linkCustomer(m, o.id);
    return say(chat, 'Nuk e gjeta këtë porosi me këtë email. Kontrolloje kodin (p.sh. GG-1108) dhe email-in, ose shtyp butonin "Hap Telegramin" në faqen e pagesës.');
  }

  const o = await one<{ id: number }>('SELECT id FROM orders WHERE telegram_chat_id = $1 ORDER BY created_at DESC LIMIT 1', [chat]);
  if (!o) return say(chat, HELP);
  const t = await ensureTopic(o.id);
  if (!t) return say(chat, 'Mesazhi u mor. Supporti do të të shkruajë së shpejti. 🙏');
  await tg('copyMessage', { chat_id: t.group, message_thread_id: Number(t.topic), from_chat_id: chat, message_id: m.message_id });
}

async function onGroup(m: Msg) {
  if (m.from?.is_bot) return;
  const text = (m.text || '').trim();
  const cmd = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0].toLowerCase() : '';
  const st = await getSettings();
  const chat = String(m.chat.id);

  // lidhja e grupit të supportit me panelin: /lidh KODI
  if (cmd === '/lidh') {
    const code = (text.split(/\s+/)[1] || '').toUpperCase();
    if (!st.tg_link_code || code !== st.tg_link_code) return say(chat, 'Kodi nuk është i saktë. Merre kodin nga paneli → Cilësimet → Telegram.', m.message_thread_id);
    if (!m.chat.is_forum) return say(chat, '⚠️ Aktivizo <b>Topics</b> te cilësimet e grupit (Edit → Topics), pastaj dërgo përsëri komandën.');
    await setSetting('tg_group_id', chat);
    await setSetting('tg_group_title', m.chat.title || '');
    await setSetting('tg_link_code', null);
    revalidatePath('/admin/settings');
    return say(chat, '✅ Grupi u lidh me panelin. Çdo porosi e re do të hapë këtu temën e saj.\n\nSigurohu që boti është <b>admin</b> me të drejtën "Manage topics".', m.message_thread_id);
  }

  if (chat !== st.tg_group_id || !m.message_thread_id) return;
  const o = await one<{ id: number; telegram_chat_id: string | null }>(
    'SELECT id, telegram_chat_id FROM orders WHERE telegram_topic_chat = $1 AND telegram_topic_id = $2', [chat, String(m.message_thread_id)]);
  if (!o) return;
  const who = m.from?.first_name || m.from?.username || 'supporti';
  const thread = m.message_thread_id;

  if (cmd === '/info') {
    const full = (await getOrder(o.id))!;
    return say(chat, summary(full, canonicalSite()), thread);
  }
  if (cmd === '/paguar') {
    await q(`UPDATE orders SET payment_status = 'PAID', paid_at = COALESCE(paid_at, now()), paid_by = COALESCE(paid_by, 'MANUAL'), updated_at = now() WHERE id = $1`, [o.id]);
    await logEvent(o.id, 'PAID', 'Nga Telegram: ' + who, null);
    revalidatePath('/admin', 'layout');
    await fulfillOrder(o.id).catch((e) => console.error('[fulfill]', e.message));
    await createCommissions(o.id).catch((e) => console.error('[aff]', e.message));
    return onPaid(o.id, who);
  }
  if (cmd === '/instaluar') {
    await q(`UPDATE orders SET install_status = 'DONE', installed_at = now(), updated_at = now() WHERE id = $1`, [o.id]);
    await logEvent(o.id, 'INSTALLED', 'Nga Telegram: ' + who, null);
    revalidatePath('/admin', 'layout');
    return onInstalled(o.id, who);
  }
  if (cmd || text.startsWith('//')) return; // komandë tjetër ose shënim i brendshëm

  if (!o.telegram_chat_id) return say(chat, '⚠️ Klienti ende s\'ka hapur botin, prandaj mesazhi nuk iu dërgua. Shkruaji direkt në Telegram ose prit sa të lidhet.', thread);
  await tg('copyMessage', { chat_id: o.telegram_chat_id, from_chat_id: chat, message_id: m.message_id });
}
