// Njoftimi me shkrim se roboti është instaluar dhe aktivizuar: nga ky moment nis afati 72-orësh.
import 'server-only';
import { tg, tgEnabled } from './telegram';
import { dtDubai } from './format';
import { REFUND_WINDOW_HOURS } from './terms';

export function activationMessage(a: { customer_name: string; number: number; product: string; terms_version: string; page_language: string | null }, notifiedAt: Date, site: string) {
  const deadline = new Date(notifiedAt.getTime() + REFUND_WINDOW_HOURS * 3600_000);
  const terms = `${site}/terms-of-service`;
  if (a.page_language === 'sq') {
    return {
      subject: `${/^GG\b/i.test(a.product) ? a.product : 'GG BOT ' + a.product} është gati — porosia GG-${a.number}`,
      text: `Përshëndetje ${a.customer_name},\n\nJu njoftojmë me shkrim se roboti ${a.product} (porosia GG-${a.number}) u instalua dhe u aktivizua dhe është gati për përdorim.\n\nKoha e këtij njoftimi: ${dtDubai(notifiedAt)}.\nSipas Kushteve të shërbimit dhe rimbursimit (versioni ${a.terms_version}), kërkesat për rimbursim për ndryshim mendjeje duhet të dërgohen brenda 72 orëve, deri më ${dtDubai(deadline)}. Pas instalimit mund të mbahet 20% e shumës së paguar, plus vetëm taksat ligjërisht të pakthyeshme. Të drejtat tuaja ligjore mbeten të paprekura.\n\nKushtet: ${terms}\n\nTheonepercent · 1% Albania`,
    };
  }
  return {
    subject: `Your ${/^GG\b/i.test(a.product) ? a.product : 'GG BOT ' + a.product} is ready — order GG-${a.number}`,
    text: `Hello ${a.customer_name},\n\nThis is written confirmation that your ${a.product} robot (order GG-${a.number}) has been installed and activated and is ready to use.\n\nTime of this notice: ${dtDubai(notifiedAt)}.\nUnder the Terms of Service and Refund Policy (version ${a.terms_version}), change-of-mind refund requests must be submitted within 72 hours, by ${dtDubai(deadline)}. A 20% installation and service fee, plus legally non-refundable taxes, may be deducted where permitted by law. Your statutory rights remain unaffected.\n\nTerms: ${terms}\n\nTheonepercent · 1% Albania`,
  };
}

export const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

/** Dërgon email-in përmes Resend (RESEND_API_KEY + MAIL_FROM në Vercel). Kthen id-në e mesazhit. */
export async function sendEmail(to: string, subject: string, text: string) {
  const r = await fetch((process.env.RESEND_API_BASE || 'https://api.resend.com') + '/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text, reply_to: process.env.MAIL_REPLY_TO || undefined }),
    cache: 'no-store',
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Email: ' + (d?.message || 'HTTP ' + r.status));
  return String(d.id || '');
}

export async function sendTelegram(chatId: string, text: string) {
  if (!tgEnabled()) throw new Error('Boti i Telegramit nuk është aktiv');
  await tg('sendMessage', { chat_id: chatId, text });
}
