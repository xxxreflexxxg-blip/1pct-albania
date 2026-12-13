'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { requireOwner, requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { logEvent } from '@/lib/orders';
import { getSettings } from '@/lib/settings';
import { ACCEPTANCE_SELECT, refundCalc, type Acceptance } from '@/lib/terms';
import { activationMessage, emailEnabled, sendEmail, sendTelegram } from '@/lib/terms-notify';
import { syncOrder } from '@/lib/aff/engine';
import { siteUrl as canonicalSite } from '@/lib/site';

const idOf = (fd: FormData) => { const n = Number(fd.get('id')); if (!Number.isInteger(n) || n <= 0) throw new Error('ID e pavlefshme'); return n; };
const load = (id: number) => one<Acceptance>(`${ACCEPTANCE_SELECT} WHERE a.id = $1`, [id]);
const back = (id: number, qs = '') => redirect(`/admin/terms/${id}${qs ? '?' + qs : ''}`);

async function siteUrl() {
  return canonicalSite();
}

/** Hapi 1: konfirmo që roboti u instalua dhe u aktivizua. */
export async function confirmActivation(fd: FormData) {
  const s = await requireUser();
  const id = idOf(fd);
  const a = await load(id);
  if (!a) redirect('/admin/terms');
  if (a!.payment_status !== 'PAID') back(id, 'err=notpaid');
  const acc = await one<{ account_status: string | null }>('SELECT account_status FROM orders WHERE id = $1', [a!.order_id]);
  if (acc?.account_status === 'NEEDS_LOGIN') back(id, 'err=needslogin');
  if (!a!.installation_activated_at) {
    await q('UPDATE terms_acceptances SET installation_activated_at = now(), installation_activated_by = $2, updated_at = now() WHERE id = $1', [id, s.uid]);
    await q(`UPDATE orders SET install_status = 'DONE', installed_at = COALESCE(installed_at, now()), assigned_to = COALESCE(assigned_to, $2), updated_at = now() WHERE id = $1`, [a!.order_id, s.uid]);
    await logEvent(a!.order_id, 'INSTALLED', 'Instalimi dhe aktivizimi u konfirmuan (Terms Acceptance)', s.uid);
  }
  revalidatePath('/admin', 'layout');
  back(id, 'ok=activated');
}

/** Hapi 2: dërgo njoftimin me shkrim. Nga koha e këtij njoftimi nis afati 72-orësh. */
export async function sendActivation(fd: FormData) {
  const s = await requireUser();
  const id = idOf(fd);
  const mode = String(fd.get('mode') || 'auto');
  const a = await load(id);
  if (!a) redirect('/admin/terms');
  if (!a!.installation_activated_at) back(id, 'err=notactivated');
  const firstTime = !a!.activation_notified_at;
  const at = a!.activation_notified_at ? new Date(a!.activation_notified_at) : new Date();
  const msg = activationMessage(a!, at, await siteUrl());
  const channels: string[] = [];
  const errors: string[] = [];
  if (mode === 'auto') {
    if (emailEnabled()) { try { const mid = await sendEmail(a!.customer_email, msg.subject, msg.text); channels.push('EMAIL' + (mid ? ':' + mid : '')); } catch (e) { errors.push((e as Error).message); } }
    if (a!.telegram_chat_id) { try { await sendTelegram(a!.telegram_chat_id, msg.text); channels.push('TELEGRAM_BOT'); } catch (e) { errors.push((e as Error).message); } }
    if (!channels.length) back(id, 'err=' + encodeURIComponent(errors.length ? errors.join(' · ').slice(0, 180) : 'nochannel'));
  } else if (mode === 'manual_email' || mode === 'manual_telegram') {
    if (fd.get('confirm') !== 'on') back(id, 'err=confirm');
    channels.push(mode === 'manual_email' ? 'MANUAL_EMAIL' : 'MANUAL_TELEGRAM');
  } else back(id, 'err=mode');

  if (firstTime) {
    await q(`UPDATE terms_acceptances SET activation_notified_at = $2, activation_notified_by = $3, activation_channel = $4, activation_message = $5, updated_at = now() WHERE id = $1`,
      [id, at.toISOString(), s.uid, channels.join(', '), `${msg.subject}\n\n${msg.text}`]);
  }
  await logEvent(a!.order_id, 'NOTE', `${firstTime ? 'Njoftimi i gatishmërisë u dërgua' : 'Njoftimi i gatishmërisë u ridërgua (afati mbetet nga njoftimi i parë)'} · ${channels.join(', ')}`, s.uid);
  revalidatePath('/admin/terms');
  back(id, 'ok=notified');
}

/** Rimbursimi: regjistro kërkesën dhe të dhënat. Llogaritja bëhet automatikisht. */
export async function saveRefund(fd: FormData) {
  const s = await requireOwner();
  const id = idOf(fd);
  const a = await load(id);
  if (!a) redirect('/admin/terms');
  const type = String(fd.get('refund_type') || '');
  if (!['CHANGE_OF_MIND', 'DEFECT', 'NON_DELIVERY', 'STATUTORY', 'BEFORE_WORK', 'WORK_STARTED'].includes(type)) back(id, 'err=type');
  const reqRaw = String(fd.get('refund_requested_at') || '').trim();
  const requested = reqRaw ? new Date(reqRaw.length === 16 ? reqRaw + ':00+04:00' : reqRaw) : new Date();
  if (isNaN(requested.getTime())) back(id, 'err=date');
  const cents = (k: string) => { const v = String(fd.get(k) || '').replace(',', '.').trim(); if (!v) return null; const n = Math.round(Number(v) * 100); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  const taxes = cents('refund_taxes') ?? 0, work = cents('refund_work'), manual = cents('refund_manual');
  if ([taxes, work ?? 0, manual ?? 0].some((n) => Number.isNaN(n))) back(id, 'err=amount');
  if ((taxes as number) > a!.amount_cents) back(id, 'err=amount');
  const taxNote = String(fd.get('refund_tax_note') || '').trim().slice(0, 500) || null;
  if ((taxes as number) > 0 && !taxNote) back(id, 'err=taxnote');
  const notes = String(fd.get('refund_notes') || '').trim().slice(0, 2000) || null;
  const calc = refundCalc({ ...a!, refund_type: type, refund_requested_at: requested.toISOString(), refund_taxes_cents: taxes as number, refund_work_cents: work, refund_manual_cents: manual });
  const status = calc.manual ? 'MANUAL_REVIEW' : calc.eligible === false ? 'INELIGIBLE' : 'REQUESTED';
  await q(`UPDATE terms_acceptances SET refund_type = $2, refund_requested_at = $3, refund_taxes_cents = $4, refund_tax_note = $5, refund_work_cents = $6,
             refund_manual_cents = $7, refund_notes = $8, refund_status = $9, refund_decided_by = NULL, refund_decided_at = NULL, updated_at = now() WHERE id = $1`,
    [id, type, requested.toISOString(), taxes, taxNote, work, manual, notes, status]);
  await logEvent(a!.order_id, 'NOTE', `Kërkesë rimbursimi (${type}) e regjistruar · statusi: ${status}`, s.uid);
  await syncOrder(a!.order_id, `Kërkesë rimbursimi (${status})`, s.uid).catch((e) => console.error('[aff sync]', e.message));
  revalidatePath('/admin/terms');
  back(id, 'ok=refund');
}

export async function decideRefund(fd: FormData) {
  const s = await requireOwner();
  const id = idOf(fd);
  const decision = String(fd.get('decision') || '');
  if (!['APPROVED', 'REJECTED', 'REFUNDED', 'MANUAL_REVIEW'].includes(decision)) back(id, 'err=decision');
  const a = await load(id);
  if (!a) redirect('/admin/terms');
  if (!a!.refund_type) back(id, 'err=norequest');
  const calc = refundCalc(a!);
  // kërkesat vetëm për ndryshim mendjeje pas afatit nuk aprovohen (ndrysho llojin nëse është defekt / e drejtë ligjore)
  if ((decision === 'APPROVED' || decision === 'REFUNDED') && calc.eligible === false) back(id, 'err=ineligible');
  if ((decision === 'APPROVED' || decision === 'REFUNDED') && calc.manual && a!.refund_manual_cents == null) back(id, 'err=manualamount');
  await q('UPDATE terms_acceptances SET refund_status = $2, refund_decided_by = $3, refund_decided_at = now(), updated_at = now() WHERE id = $1', [id, decision, s.uid]);
  if (decision === 'REFUNDED') await q(`UPDATE orders SET payment_status = 'REFUNDED', updated_at = now() WHERE id = $1`, [a!.order_id]);
  await syncOrder(a!.order_id, `Vendim rimbursimi: ${decision}`, s.uid).catch((e) => console.error('[aff sync]', e.message));
  await logEvent(a!.order_id, decision === 'REFUNDED' ? 'PAYMENT_REFUNDED' : 'NOTE', `Rimbursimi: ${decision}${calc.refund != null ? ' · shuma ' + (calc.refund / 100).toFixed(2) + ' ' + a!.currency : ''}`, s.uid);
  if ((decision === 'REFUNDED' || decision === 'REJECTED') && a!.customer_email && emailEnabled()) {
    const n = `GG-${a!.number}`, money = calc.refund != null ? `${(calc.refund / 100).toFixed(2)} ${a!.currency}` : '';
    await sendEmail(a!.customer_email, decision === 'REFUNDED' ? `Your refund was processed — order ${n}` : `Update on your refund request — order ${n}`,
      decision === 'REFUNDED'
        ? `Hello ${a!.customer_name},\n\nYour refund for order ${n}${money ? ` (${money})` : ''} has been processed to your original payment method. Depending on your bank or wallet it can take a few days to appear.\n\nTheonepercent · 1% Albania`
        : `Hello ${a!.customer_name},\n\nWe reviewed your refund request for order ${n} and it could not be approved under the Terms of Service. If you think this is a mistake or the robot has a defect, reply to our support on Telegram.\n\nTheonepercent · 1% Albania`).catch(() => {});
  }
  revalidatePath('/admin', 'layout');
  revalidatePath('/account', 'layout');
  back(id, 'ok=decided');
}
