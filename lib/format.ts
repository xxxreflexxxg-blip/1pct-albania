export const TZ = process.env.APP_TZ || 'Europe/Tirane';

export function money(cents: number, currency = 'EUR') {
  if (!cents) return 'Falas';
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}
export function dt(d: string | Date | null | undefined) {
  if (!d) return '—';
  return new Intl.DateTimeFormat('sq-AL', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
}
export function day(d: string | Date | null | undefined) {
  if (!d) return '—';
  return new Intl.DateTimeFormat('sq-AL', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(d));
}

export const PAY_LABEL: Record<string, string> = { PENDING: 'Në pritje', PAID: 'Paguar', CANCELLED: 'Anuluar', REFUNDED: 'Rimbursuar' };
export const INSTALL_LABEL: Record<string, string> = { PENDING: 'Pa instaluar', IN_PROGRESS: 'Në proces', DONE: 'Instaluar' };
export const METHOD_LABEL: Record<string, string> = { WHOP: 'Whop', POK: 'POK', CRYPTO: 'Kripto', FREE: 'Falas (FP Trading)', MANUAL: 'Manual' };
export const SOURCE_LABEL: Record<string, string> = { REAL: 'Real', DEMO: 'Demo', BACKTEST: 'Backtest' };
export const PERIOD_LABEL: Record<string, string> = { '30D': '30 ditë', '90D': '90 ditë', YEAR: 'Viti' };
export function eur(cents: number, currency = 'EUR') {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format((cents || 0) / 100);
}
