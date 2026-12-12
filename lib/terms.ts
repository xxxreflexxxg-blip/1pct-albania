// Pranimi i kushteve të shërbimit: ruhet para çdo pagese, me kopjen e saktë të tekstit që pa klienti.
import 'server-only';
import { one, q } from './db';
import { TERMS_CHECKBOX_EN, TERMS_CHECKBOX_SQ, TERMS_NOTICE_EN, TERMS_NOTICE_SQ, TERMS_SNAPSHOT_JSON, TERMS_SNAPSHOT_SHA256, TERMS_VERSION } from './terms-content';

export { TERMS_VERSION, TERMS_NOTICE_EN, TERMS_CHECKBOX_EN, TERMS_SNAPSHOT_SHA256 };
export const REFUND_WINDOW_HOURS = 72;
export const INSTALL_FEE_RATE = 0.2;

export async function recordAcceptance(a: {
  orderId: number; name: string; email: string; product: string; amountCents: number; currency: string;
  cryptoAmount: number | null; method: string; ip: string | null; userAgent: string | null; lang: string | null;
}) {
  // ruhet teksti në gjuhën që pa klienti (anglisht ose shqip)
  const sq = a.lang === 'sq';
  await q('INSERT INTO terms_snapshots (sha256, version, content) VALUES ($1,$2,$3) ON CONFLICT (sha256) DO NOTHING',
    [TERMS_SNAPSHOT_SHA256, TERMS_VERSION, TERMS_SNAPSHOT_JSON]);
  const r = await one<{ id: number; accepted_at: string }>(
    `INSERT INTO terms_acceptances (order_id, customer_name, customer_email, product, amount_cents, currency, crypto_amount, payment_method,
       terms_version, terms_sha256, notice_text, checkbox_text, accepted, client_ip, user_agent, page_language)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE,$13,$14,$15) RETURNING id, accepted_at`,
    [a.orderId, a.name.trim(), a.email.trim().toLowerCase(), a.product, a.amountCents, a.currency, a.cryptoAmount, a.method,
     TERMS_VERSION, TERMS_SNAPSHOT_SHA256, sq ? TERMS_NOTICE_SQ : TERMS_NOTICE_EN, sq ? TERMS_CHECKBOX_SQ : TERMS_CHECKBOX_EN, a.ip, (a.userAgent || '').slice(0, 400), sq ? 'sq' : 'en']);
  return r!;
}

export type Acceptance = {
  id: number; order_id: number; customer_name: string; customer_email: string; product: string; amount_cents: number; currency: string;
  crypto_amount: string | null; payment_method: string; terms_version: string; terms_sha256: string; notice_text: string; checkbox_text: string;
  accepted: boolean; accepted_at: string; client_ip: string | null; user_agent: string | null; page_language: string | null;
  installation_activated_at: string | null; activation_notified_at: string | null; activation_channel: string | null; activation_message: string | null;
  refund_type: string | null; refund_requested_at: string | null; refund_taxes_cents: number; refund_tax_note: string | null; refund_work_cents: number | null;
  refund_manual_cents: number | null; refund_status: string; refund_notes: string | null; refund_decided_at: string | null;
  // nga porosia
  number: number; payment_status: string; paid_at: string | null; paid_by: string | null; payment_ref: string | null; install_status: string;
  customer_telegram: string; telegram_chat_id: string | null;
};

export const ACCEPTANCE_SELECT = `SELECT a.*, o.number, o.payment_status, o.paid_at, o.paid_by, o.payment_ref, o.install_status, o.customer_telegram, o.telegram_chat_id
  FROM terms_acceptances a JOIN orders o ON o.id = a.order_id`;

/** Llogaritja e rimbursimit sipas pikës 4 të kushteve. Të gjitha shumat në cent. */
export function refundCalc(a: Pick<Acceptance, 'amount_cents' | 'installation_activated_at' | 'activation_notified_at' | 'refund_type' | 'refund_requested_at' | 'refund_taxes_cents' | 'refund_work_cents' | 'refund_manual_cents'>, now = new Date()) {
  const paid = a.amount_cents;
  const notified = a.activation_notified_at ? new Date(a.activation_notified_at) : null;
  const deadline = notified ? new Date(notified.getTime() + REFUND_WINDOW_HOURS * 3600_000) : null;
  const requested = a.refund_requested_at ? new Date(a.refund_requested_at) : null;
  const ref = requested || now; // vlen koha e dërgimit të kërkesës
  const taxes = Math.max(0, a.refund_taxes_cents || 0);
  const fee = Math.round(paid * INSTALL_FEE_RATE);
  let stage: 'BEFORE_WORK' | 'WORK_STARTED' | 'INSTALLED' | 'NOTIFIED';
  if (notified) stage = 'NOTIFIED'; else if (a.installation_activated_at) stage = 'INSTALLED'; else stage = 'BEFORE_WORK';
  const type = a.refund_type || (stage === 'BEFORE_WORK' ? 'BEFORE_WORK' : 'CHANGE_OF_MIND');
  let eligible: boolean | null = null; let reason = ''; let deduction = 0; let manual = false;
  if (type === 'DEFECT' || type === 'NON_DELIVERY' || type === 'STATUTORY') {
    manual = true; eligible = null; reason = 'Shqyrtim manual (pika 6): defekt, mosdorëzim ose të drejta ligjore. Afati 72-orësh nuk zbatohet.';
    deduction = 0;
  } else if (type === 'BEFORE_WORK') {
    eligible = true; reason = 'Anulim para fillimit të punës: rimbursim i plotë.'; deduction = 0;
  } else if (type === 'WORK_STARTED') {
    eligible = true; deduction = Math.min(Math.max(0, a.refund_work_cents ?? 0), fee);
    reason = 'Puna ka nisur por s’ka përfunduar: mbahet vetëm puna e dokumentuar, maks. 20%.';
  } else { // CHANGE_OF_MIND
    if (!notified) { eligible = true; deduction = fee; reason = 'Instaluar, por njoftimi i gatishmërisë nuk është dërguar ende: afati 72-orësh nuk ka nisur.'; }
    else if (deadline && ref.getTime() <= deadline.getTime()) { eligible = true; deduction = fee; reason = 'Brenda 72 orëve nga njoftimi i gatishmërisë: rimbursohet pas zbritjes 20%.'; }
    else { eligible = false; deduction = 0; reason = 'Afati 72-orësh ka kaluar: kërkesa vetëm për ndryshim mendjeje refuzohet (të drejtat ligjore mbeten).'; }
  }
  const refund = manual ? (a.refund_manual_cents ?? null) : eligible ? Math.max(0, paid - deduction - taxes) : 0;
  return { paid, fee, deduction, taxes, refund, eligible, manual, reason, type, stage, deadline, msLeft: deadline ? deadline.getTime() - now.getTime() : null };
}
