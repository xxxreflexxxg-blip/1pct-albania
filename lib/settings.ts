import 'server-only';
import { q } from './db';

export const NETWORKS = ['TRC20', 'ERC20', 'BEP20'] as const;
export type Network = (typeof NETWORKS)[number];

export const NETWORK_INFO: Record<Network, { label: string; chain: string; tx: (h: string) => string; addr: (a: string) => string; addrRe: RegExp; txRe: RegExp }> = {
  TRC20: { label: 'USDT TRC20', chain: 'Tron', tx: (h) => `https://tronscan.org/#/transaction/${h}`, addr: (a) => `https://tronscan.org/#/address/${a}`, addrRe: /^T[1-9A-HJ-NP-Za-km-z]{33}$/, txRe: /^(0x)?[0-9a-fA-F]{64}$/ },
  ERC20: { label: 'USDT ERC20', chain: 'Ethereum', tx: (h) => `https://etherscan.io/tx/${h}`, addr: (a) => `https://etherscan.io/address/${a}`, addrRe: /^0x[0-9a-fA-F]{40}$/, txRe: /^0x[0-9a-fA-F]{64}$/ },
  BEP20: { label: 'USDT BEP20', chain: 'BNB Smart Chain', tx: (h) => `https://bscscan.com/tx/${h}`, addr: (a) => `https://bscscan.com/address/${a}`, addrRe: /^0x[0-9a-fA-F]{40}$/, txRe: /^0x[0-9a-fA-F]{64}$/ },
};

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await q<{ key: string; value: string | null }>('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value ?? '']));
}

export async function setSetting(key: string, value: string | null) {
  await q(`INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [key, value]);
}

/** Kursi EUR → USDT (p.sh. 1.08). Shuma në USDT rrumbullakoset lart në numër të plotë. */
export function usdtAmount(priceCents: number, rate: number) {
  return Math.ceil((priceCents / 100) * (rate > 0 ? rate : 1));
}
