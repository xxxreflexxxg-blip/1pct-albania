// Rregullat e programit të partnerëve. Ruhen me version: çdo ndryshim vlen vetëm për shitjet e ardhshme dhe regjistrohet.
import 'server-only';
import { z } from 'zod';
import { one, q } from '../db';

export const RANKS = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND', 'LEGEND'] as const;
export type Rank = (typeof RANKS)[number];
export const HARD_CAP_BPS = 3500; // kufi absolut: 35% e shitjes, i pandryshueshëm nga paneli
export const AFF_TERMS_VERSION = 'A1.1';

const rank = z.object({ rank: z.enum(RANKS), minQualified: z.number().int().min(0), minPersonalSales: z.number().int().min(0), rateBps: z.number().int().min(0).max(3000) });
export const ConfigSchema = z.object({
  programEnabled: z.boolean(),
  levels: z.object({
    l1: z.object({ enabled: z.boolean() }),
    l2: z.object({ enabled: z.boolean(), rateBps: z.number().int().min(0).max(1500) }),
    l3: z.object({ enabled: z.boolean(), rateBps: z.number().int().min(0).max(1000) }),
  }),
  maxTotalBps: z.number().int().min(0).max(HARD_CAP_BPS),
  ranks: z.array(rank).length(6),
  qualificationDays: z.number().int().min(7).max(365),
  pendingDays: z.number().int().min(0).max(180),
  reserveBps: z.number().int().min(0).max(5000),
  reserveDays: z.number().int().min(0).max(365),
  minWithdrawalCents: z.number().int().min(0),
  payoutWeekday: z.number().int().min(0).max(6), // 5 = e premte
  payoutTz: z.string().min(1),
  attributionDays: z.number().int().min(1).max(365),
  taxBps: z.number().int().min(0).max(5000), // pjesa e çmimit që nuk është e komisionueshme (TVSH etj.)
  products: z.record(z.string(), z.object({ l1OverrideBps: z.number().int().min(0).max(3000).nullable(), repeatEligible: z.boolean(), excluded: z.boolean() })),
  leaderboardEnabled: z.boolean(),
});
export type AffConfig = z.infer<typeof ConfigSchema>;

export const DEFAULT_CONFIG: AffConfig = {
  programEnabled: true,
  levels: { l1: { enabled: true }, l2: { enabled: false, rateBps: 700 }, l3: { enabled: false, rateBps: 300 } },
  maxTotalBps: 3500,
  ranks: [
    { rank: 'BRONZE', minQualified: 0, minPersonalSales: 0, rateBps: 2000 },
    { rank: 'SILVER', minQualified: 5, minPersonalSales: 5, rateBps: 2100 },
    { rank: 'GOLD', minQualified: 15, minPersonalSales: 12, rateBps: 2200 },
    { rank: 'PLATINUM', minQualified: 30, minPersonalSales: 25, rateBps: 2300 },
    { rank: 'DIAMOND', minQualified: 50, minPersonalSales: 40, rateBps: 2400 },
    { rank: 'LEGEND', minQualified: 100, minPersonalSales: 75, rateBps: 2500 },
  ],
  qualificationDays: 90,
  pendingDays: 0, // pritje shtesë; afati 72-orësh i kthimit të parave zbatohet gjithmonë
  reserveBps: 1000,
  reserveDays: 90,
  minWithdrawalCents: 10000,
  payoutWeekday: 5,
  payoutTz: 'Asia/Dubai',
  attributionDays: 30,
  taxBps: 0,
  products: {},
  leaderboardEnabled: true,
};

/** Rregullat që shkelin kufirin ose renditjen logjike të rangjeve refuzohen para publikimit. */
export function validateConfig(c: AffConfig) {
  const errs: string[] = [];
  const maxL1 = Math.max(...c.ranks.map((r) => r.rateBps), ...Object.values(c.products).map((p) => p.l1OverrideBps ?? 0));
  const worst = maxL1 + c.levels.l2.rateBps + c.levels.l3.rateBps;
  if (c.maxTotalBps > HARD_CAP_BPS) errs.push('Kufiri maksimal nuk mund të kalojë 35%.');
  if (worst > c.maxTotalBps) errs.push(`Kombinimi më i lartë i mundshëm (${worst / 100}%) kalon kufirin ${c.maxTotalBps / 100}%.`);
  c.ranks.forEach((r, i) => {
    if (r.rank !== RANKS[i]) errs.push('Rendi i rangjeve është i gabuar.');
    if (i > 0 && (r.minQualified < c.ranks[i - 1].minQualified || r.minPersonalSales < c.ranks[i - 1].minPersonalSales || r.rateBps < c.ranks[i - 1].rateBps)) errs.push(`Rangu ${r.rank} duhet të ketë kërkesa dhe përqindje ≥ rangut të mëparshëm.`);
  });
  if (c.ranks[0].minQualified !== 0 || c.ranks[0].minPersonalSales !== 0) errs.push('BRONZE duhet të nisë nga 0.');
  return errs;
}

export async function getConfig(): Promise<AffConfig & { version: number }> {
  const r = await one<{ id: number; config: unknown }>('SELECT id, config FROM aff_config_versions ORDER BY id DESC LIMIT 1');
  if (!r) return { ...DEFAULT_CONFIG, version: 0 };
  const raw = typeof r.config === 'string' ? JSON.parse(r.config) : r.config;
  const parsed = ConfigSchema.safeParse({ ...DEFAULT_CONFIG, ...(raw as object) });
  return { ...(parsed.success ? parsed.data : DEFAULT_CONFIG), version: r.id };
}

export async function publishConfig(c: AffConfig, reason: string, userId: number) {
  const parsed = ConfigSchema.parse(c);
  const errs = validateConfig(parsed);
  if (errs.length) return { ok: false as const, errors: errs };
  const r = await one<{ id: number }>('INSERT INTO aff_config_versions (config, reason, published_by) VALUES ($1::jsonb,$2,$3) RETURNING id', [JSON.stringify(parsed), reason, userId]);
  return { ok: true as const, version: r!.id };
}

export const configHistory = () => q<{ id: number; reason: string; created_at: string; name: string | null }>(
  'SELECT v.id, v.reason, v.created_at, u.name FROM aff_config_versions v LEFT JOIN users u ON u.id = v.published_by ORDER BY v.id DESC LIMIT 50');

export function rankFor(c: AffConfig, qualified: number, personalSales: number) {
  let best = c.ranks[0];
  for (const r of c.ranks) if (qualified >= r.minQualified || personalSales >= r.minPersonalSales) best = r;
  return best;
}

/** Data e ardhshme e pagesave (p.sh. e premte, ora e Dubait). */
export function nextPayoutDate(c: AffConfig, from = new Date()) {
  const local = new Date(from.toLocaleString('en-US', { timeZone: c.payoutTz }));
  const add = (c.payoutWeekday - local.getDay() + 7) % 7 || 7;
  const d = new Date(local); d.setDate(local.getDate() + add);
  return d.toISOString().slice(0, 10);
}
