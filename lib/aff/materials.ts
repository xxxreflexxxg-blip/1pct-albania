// Materialet zyrtare të paracaktuara (shfaqen derisa administratori të shtojë të vetat). {LINK} zëvendësohet me linkun e partnerit.
export type Material = { kind: string; title: string; body: string | null; url: string | null; lang: string };
const RISK_EN = 'Risk warning: Trading gold (XAUUSD) and other leveraged products involves a high level of risk and may not be suitable for everyone. Past performance does not guarantee future results. Only trade with money you can afford to lose.';
const RISK_SQ = 'Paralajmërim rreziku: Tregtimi i arit (XAUUSD) dhe produkteve me levë ka rrezik të lartë dhe mund të mos jetë i përshtatshëm për të gjithë. Rezultatet e kaluara nuk garantojnë rezultatet e ardhshme. Tregto vetëm me para që mund t’i humbasësh.';
export const DEFAULT_MATERIALS: Material[] = [
  { kind: 'LOGO', title: '1% Albania logo (SVG)', body: null, url: '/favicon.svg', lang: 'all' },
  { kind: 'LOGO', title: '1% Albania icon (PNG 512)', body: null, url: '/icon-512.png', lang: 'all' },
  { kind: 'IMAGE', title: 'GG BOT 4', body: null, url: '/img/robot-gg-bot-4.svg', lang: 'all' },
  { kind: 'IMAGE', title: 'GG BOT 10', body: null, url: '/img/robot-gg-bot-10.svg', lang: 'all' },
  { kind: 'IMAGE', title: 'GG SCALPER AL', body: null, url: '/img/robot-gg-scalper-al.svg', lang: 'all' },
  { kind: 'STORY', title: 'Social share image (1200×630)', body: null, url: '/og/home.jpg', lang: 'all' },
  { kind: 'TEXT', title: 'Telegram post', lang: 'en', url: null, body: 'I use GG BOT, an automated gold (XAUUSD) robot for MetaTrader 5 by 1% Albania. Installation is done for you on Telegram.\n\nSee the robots and the published results here: {LINK}\n\n#ad I am an affiliate and may earn a commission if you buy through my link.\n\n' + RISK_EN },
  { kind: 'TEXT', title: 'Postim për Telegram', lang: 'sq', url: null, body: 'Përdor GG BOT, robotin automatik për arin (XAUUSD) në MetaTrader 5 nga 1% Albania. Instalimi bëhet për ty në Telegram.\n\nShiko robotët dhe rezultatet e publikuara këtu: {LINK}\n\n#reklamë Jam partner dhe mund të marr komision nëse blen përmes linkut tim.\n\n' + RISK_SQ },
  { kind: 'DESCRIPTION', title: 'Short product description', lang: 'en', url: null, body: 'GG BOT is a family of Expert Advisors for MetaTrader 5 that trade gold (XAUUSD) automatically, from 4 to 20 entries per setup. Purchase includes guided installation on your MT5 account.' },
  { kind: 'DESCRIPTION', title: 'Përshkrim i shkurtër', lang: 'sq', url: null, body: 'GG BOT është një familje robotësh (Expert Advisor) për MetaTrader 5 që tregtojnë arin (XAUUSD) automatikisht, nga 4 deri në 20 hyrje. Blerja përfshin instalimin e udhëhequr në llogarinë tënde MT5.' },
  { kind: 'PERFORMANCE', title: 'Approved performance statement', lang: 'en', url: null, body: 'Performance figures are published on the official results page: {LINK}. Only quote figures from that page, with their period and source, and always add the risk warning.' },
  { kind: 'DISCLOSURE', title: 'Affiliate disclosure', lang: 'en', url: null, body: 'Disclosure: I am an affiliate of Theonepercent (1% Albania). If you purchase through my link I may receive a commission, at no extra cost to you.' },
  { kind: 'DISCLOSURE', title: 'Deklarim partneriteti', lang: 'sq', url: null, body: 'Deklaratë: Jam partner i Theonepercent (1% Albania). Nëse blen përmes linkut tim mund të marr komision, pa asnjë kosto shtesë për ty.' },
  { kind: 'DISCLAIMER', title: 'Risk disclaimer', lang: 'en', url: null, body: RISK_EN },
  { kind: 'DISCLAIMER', title: 'Paralajmërim rreziku', lang: 'sq', url: null, body: RISK_SQ },
];
