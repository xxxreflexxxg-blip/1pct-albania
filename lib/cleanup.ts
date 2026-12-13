// Pastrimi automatik: anulon porositë e harruara dhe fshin të dhëna të vjetra.
import 'server-only';
import { q } from './db';
import { logEvent } from './orders';
import { getSettings, setSetting } from './settings';

export const CANCEL_AFTER_HOURS = Number(process.env.CLEANUP_HOURS ?? 48);

export async function runCleanup(opts: { force?: boolean } = {}) {
  if (!opts.force) {
    const st = await getSettings();
    if (Date.now() - Number(st.cleanup_at || 0) < 60 * 60_000) return { skipped: true };
  }
  await setSetting('cleanup_at', String(Date.now()));
  // 1) porosi nga faqja, pa pagesë dhe pa foto pagese pas 48 orësh
  const cancelled = await q<{ id: number }>(
    `UPDATE orders o SET payment_status = 'CANCELLED', auto_cancelled = TRUE, updated_at = now()
     WHERE o.payment_status = 'PENDING' AND o.source = 'WEB' AND o.is_sample = FALSE
       AND ((o.payment_method IN ('POK','CRYPTO','WHOP') AND o.created_at < now() - make_interval(hours => $1))
         OR (o.payment_method = 'FREE' AND o.created_at < now() - interval '14 days'))
       AND NOT EXISTS (SELECT 1 FROM payment_proofs p WHERE p.order_id = o.id)
     RETURNING o.id`, [CANCEL_AFTER_HOURS]);
  for (const c of cancelled) await logEvent(c.id, 'AUTO_CANCELLED', `Anuluar automatikisht: pa pagesë pas ${CANCEL_AFTER_HOURS} orësh`, null);
  // 2) fotot e pagesave të porosive të anuluara para më shumë se 30 ditësh
  await q(`DELETE FROM payment_proofs p USING orders o WHERE p.order_id = o.id AND o.payment_status = 'CANCELLED' AND o.updated_at < now() - interval '30 days'`);
  // 3) regjistrat e vjetër
  await q(`DELETE FROM login_attempts WHERE created_at < now() - interval '30 days'`);
  await q(`DELETE FROM customer_tokens WHERE (used_at IS NOT NULL OR expires_at < now()) AND created_at < now() - interval '30 days'`);
  await q(`DELETE FROM webhook_events WHERE created_at < now() - interval '30 days' AND type <> 'payment.unmatched'`);
  // giveaways: sfidat e CAPTCHA-s dhe kufiri i kërkesave (vetëm për mbrojtje, jo të dhëna personale)
  await q(`DELETE FROM staff_password_resets WHERE created_at < now() - interval '7 days'`);
  await q(`DELETE FROM giveaway_challenges WHERE used_at < now() - interval '2 days'`);
  await q(`DELETE FROM giveaway_hits WHERE created_at < now() - interval '2 days'`);
  return { cancelled: cancelled.length };
}
