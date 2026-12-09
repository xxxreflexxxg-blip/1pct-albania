// Robotët dhe rezultatet fillestare (nga raportet e backtest-it MT5).
export const ROBOTS: [slug: string, name: string, entries: number, priceCents: number, sort: number, img: string][] = [
  ['gg-bot-free', 'GG BOT FREE', 1, 0, 1, '/img/robot-gg-bot-free.svg'],
  ['gg-bot-4', 'GG BOT 4', 4, 40000, 2, '/img/robot-gg-bot-4.svg'],
  ['gg-bot-10', 'GG BOT 10', 10, 55000, 3, '/img/robot-gg-bot-10.svg'],
  ['gg-scalper-al', 'GG SCALPER AL', 20, 80000, 4, '/img/robot-gg-scalper-al.svg'],
];

type P = [ret: number, dd: number, trades: number, win: number, from: string];
export const RESULTS: Record<string, { lot: string; to: string; d: Record<'30D' | '90D' | 'YEAR', P> }> = {
  'gg-scalper-al': { lot: '0.02', to: '2026-12-02', d: { '30D': [10.1, 1.23, 401, 89.0, '2026-11-02'], '90D': [29.1, 4.74, 1251, 86.5, '2026-09-03'], YEAR: [1438.1, 7.77, 4608, 87.3, '2026-01-01'] } },
  'gg-bot-10': { lot: '0.02', to: '2026-12-08', d: { '30D': [9.5, 2.97, 233, 83.3, '2026-11-08'], '90D': [32.8, 6.08, 757, 82.8, '2026-09-09'], YEAR: [732.8, 29.53, 2688, 84.8, '2026-01-01'] } },
  'gg-bot-4': { lot: '0.02', to: '2026-12-08', d: { '30D': [7.0, 6.41, 92, 87.0, '2026-11-08'], '90D': [30.7, 7.51, 285, 87.4, '2026-09-09'], YEAR: [154.2, 24.85, 1034, 88.0, '2026-01-01'] } },
  'gg-bot-free': { lot: '0.03', to: '2026-12-08', d: { '30D': [5.7, 2.19, 23, 87.0, '2026-11-08'], '90D': [20.7, 2.56, 70, 88.6, '2026-09-09'], YEAR: [72.2, 16.83, 258, 89.9, '2026-01-01'] } },
};
