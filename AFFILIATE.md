# The 1% Partners — Affiliate program

## What it is
- Public page `/affiliate` (EN/SQ) with commission structure, ranks, calculator, FAQ and Affiliate Terms (version A1.0, `public/js/aff-terms.js`).
- Sign-up `/account/register` → email confirmation → `/affiliate/join` (terms + marketing rules) → instant approval → `/affiliate/dashboard`.
- Dashboard with 12 sections: overview, links (QR, product and campaign links, custom code), team, network tree, commissions (filters + CSV), ranks and leaderboard, analytics, wallet (ledger + CSV), withdrawals, marketing materials, support/appeals, settings (2FA, ID verification, payout destination).
- Admin `/admin/affiliates` (owner only): overview, partners, commissions (manual review, price adjustment), withdrawals (approve / reject / complete with reference and proof, CSV export), fraud center, profitability (product costs, contribution report, simulator), rules (levels, rates, ranks, periods, products, campaigns, versioned), materials, audit log.

## How money moves
1. A visitor opens `/?ref=CODE` (also `&p=product`, `&c=campaign`). The browser posts the click to `/api/aff/click` (same-origin only, not inside iframes, bots ignored). The first valid click wins for 30 days.
2. When the order is created, the attribution is attached on the server (no checkout parameter can change it).
3. Commissions are created **only** when payment is confirmed by the server (Whop webhook, TRC20 check, or staff). They are not created from the success page or from browser data.
4. Level 1 uses the partner's rank rate. Levels 2 and 3 use the configured rates **only if enabled**. There is no level compression or redistribution, and the total is capped at 35% (also enforced at runtime).
5. A commission is pending for 30 days. After that, 90% becomes available and 10% is reserved until 90 days after payment. Every movement is a balanced double-entry row in `aff_ledger` (immutable).
6. Refund request or open dispute → frozen. Refund, lost dispute or cancellation → reversed on all levels (cancelled when the installation fee was retained). Won dispute → restored. Partial refund → recalculated. If the money was already withdrawn, the partner's available balance goes negative and is recovered from future earnings.

## Database migration (v11, additive only)
New tables: `aff_config_versions, affiliates, aff_codes, aff_clicks, aff_attributions, aff_commissions, aff_commission_events, aff_ledger, aff_withdrawals, aff_rank_history, aff_risk_flags, aff_appeals, aff_audit, aff_kyc_docs, aff_materials, aff_campaigns, robot_costs, aff_recon_runs`.
New columns on `orders`: `aff_attribution_id, aff_affiliate_id, aff_campaign, aff_status, aff_note, aff_base_cents, dispute_status`.
Triggers: the sponsor cannot change (except a documented admin correction), and ledger and audit rows are immutable.
The migration runs automatically on the first request after deploy. Nothing is dropped or rewritten.

## Environment variables (Vercel)
| Variable | Needed | Notes |
|---|---|---|
| `DATA_ENCRYPTION_KEY` | **Strongly recommended, set before launch** | 32 random bytes in base64 (`openssl rand -base64 32`). Encrypts payout details, 2FA secrets and ID documents. If it is missing, a key derived from `SESSION_SECRET` is used. Never change it once data exists, or the stored data becomes unreadable. |
| `RESEND_API_KEY`, `MAIL_FROM` | Required | Account confirmation and payout-change emails. |
| `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET` | Existing | The daily reconciliation reads `GET /api/v1/payments` (read-only). |
| `CRON_SECRET` | Optional | Without it, daily jobs still run, at most once per hour. |
| `PUBLIC_SITE_URL` | Optional | Defaults to `https://www.oneggbot.com`. |

## Whop configuration
- In Whop → Developer → Webhooks, also subscribe the existing webhook to: `refund.created`, `refund.updated`, `dispute.created`, `dispute.updated`.
- **Disable Whop's own affiliate program** for these products (or never use it) so no sale pays commission twice. If a Whop payment arrives carrying Whop affiliate data, the order goes to manual review instead of paying commission.

## Background jobs (`/api/cron`, daily at 04:00 UTC via vercel.json)
Process paid orders that were missed, release matured commissions and reserves, recalculate ranks (monthly), run the ledger reconciliation, and run the Whop reconciliation for the last 48 hours. They can also be run from the admin panel.

## Enabling the program
1. Deploy, then set `DATA_ENCRYPTION_KEY`, then redeploy.
2. Add the Whop webhook events above.
3. Admin → Partners → Rules: check the values. The program is enabled with Level 1 only. Levels 2 and 3 are **off** until you have legal and payment-provider approval.
4. Admin → Partners → Profitability: enter costs per product and a minimum margin. Rules that would breach it cannot be published.
5. Have a lawyer review the Affiliate Terms (`public/js/aff-terms.js`) and the multi-level structure for the countries you operate in.

## Tests
`/tmp/aff.mjs` (Playwright, run against a local server with mock Whop and email) covers registration, duplicates, sponsors, 3-level commissions, more than three generations, missing recipients, organic, self and participant purchases, first-click attribution, duplicate webhooks, release and reserve, fake-rank attempts, promotion and downgrade, refunds and chargebacks on all levels, 2FA, ID verification, payout hold, concurrent withdrawals, negative balances, the 35% cap, admin access, privacy, ledger reconciliation and mobile layout.
