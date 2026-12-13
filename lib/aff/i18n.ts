// Përkthimet e panelit të partnerit (anglisht/shqip). Gjuha vjen nga zgjedhja e vizitorit në faqe (cookie gg_lang).
import 'server-only';
import { cookies } from 'next/headers';

const EN = {
  nav_overview: 'Overview', nav_links: 'My Referral Links', nav_team: 'My Team', nav_tree: 'Network Tree', nav_commissions: 'Commissions', nav_ranks: 'Ranks & Rewards',
  nav_analytics: 'Analytics', nav_wallet: 'Wallet', nav_withdrawals: 'Withdrawals', nav_marketing: 'Marketing Materials', nav_support: 'Support', nav_settings: 'Settings',
  partner_dashboard: 'Partner dashboard', total_earnings: 'Total earnings', available: 'Available', pending: 'Pending', reserved: 'Reserved', frozen: 'Frozen', withdrawn: 'Total withdrawn',
  processing: 'Processing', personal_sales: 'Personal sales', team_sales: 'Team sales', invited: 'Total invited', qualified: 'Qualified affiliates', rank: 'Current rank',
  direct_rate: 'Direct commission rate', next_payout: 'Next payout date', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', earnings: 'Earnings', from: 'From', to: 'To', apply: 'Apply',
  download_csv: 'Download CSV', your_link: 'Your referral link', copy: 'Copy', copied: 'Copied', share: 'Share', qr: 'QR code', product_links: 'Product links', campaign_links: 'Campaign tracking link',
  campaign_name: 'Campaign name (e.g. telegram, instagram)', build: 'Build link', custom_code: 'Custom referral code', save: 'Save', under_review_banner: 'Your partner account is under review. Your commissions are held until the review is complete. You can submit an appeal from Support.',
  suspended_banner: 'Your partner account is suspended. You can submit an appeal from Support.', empty_comm: 'No commissions yet. Share your link to get started.', status: 'Status', level: 'Level',
  product: 'Product', sale_date: 'Sale date', rate: 'Rate', base: 'Commissionable', amount: 'Commission', release: 'Release', reserve: 'Reserve', id: 'ID', order: 'Order', all: 'All', filter: 'Filter',
  min: 'Min €', max: 'Max €', history: 'History', next: 'Next', prev: 'Previous', team_l1: 'Direct (L1)', team_l2: 'Level 2', team_l3: 'Level 3', active_members: 'Active members',
  team_commissions: 'Team-generated commissions', search: 'Search', joined: 'Joined', sales: 'Sales', your_earnings_from: 'Your earnings from them', expand: 'Expand', clicks: 'Referral clicks',
  visitors: 'Unique visitors', conversion: 'Conversion rate', revenue: 'Revenue generated', refund_rate: 'Refund rate', network_growth: 'Network growth', product_perf: 'Product performance',
  ledger: 'Ledger', withdraw: 'Request withdrawal', withdraw_amount: 'Amount (EUR)', totp_code: '2FA code', min_withdrawal: 'Minimum withdrawal', requirements: 'Requirements',
  req_EMAIL: 'Verify your email', req_KYC: 'Complete identity verification (Settings)', req_2FA: 'Enable two-factor authentication (Settings)', req_PAYOUT: 'Add a payout destination (Settings)',
  req_PAYOUT_HOLD: 'Security hold after changing payout details (72 hours)', req_RESTRICTED: 'Your account has a restriction under review', req_MIN: 'Available balance below the minimum',
  req_OPEN_REQUEST: 'You already have an open withdrawal', cancel: 'Cancel', materials_rules: 'Marketing rules', support_title: 'Support', appeal: 'Submit an appeal', appeal_msg: 'Explain your situation',
  send: 'Send', settings_profile: 'Profile', public_name: 'Public name (shown to your team)', leaderboard_opt: 'Show me on the public monthly leaderboard', twofa: 'Two-factor authentication',
  twofa_on: 'Enabled', twofa_setup: 'Scan the QR code with an authenticator app, then enter the 6-digit code.', enable: 'Enable', disable: 'Disable', kyc: 'Identity verification',
  kyc_upload: 'Upload a photo of your passport or ID card (JPG, PNG or PDF, max 5 MB)', upload: 'Upload', payout: 'Payout destination', payout_method: 'Method', payout_value: 'Wallet address / IBAN',
  payout_note: 'Changing payout details requires your 2FA code, sends an email notification and pauses withdrawals for 72 hours.', leaderboard: 'Monthly leaderboard', achievements: 'Achievements',
  next_rank: 'Next rank', progress: 'Qualification progress', remaining: 'Requirements remaining', rank_history: 'Rank history', or_personal: 'or personal verified sales', none: 'None',
  pending_qual: 'Pending qualification', withdrawable_from: 'Withdrawable from', locked_title: 'Locked commissions — why and until when', next_release: 'Next unlock',
  lock_INSTALL: 'Waiting for installation confirmation. The customer’s 72-hour money-back period starts after the robot is installed and activated.',
  lock_WINDOW: '72-hour money-back period for the customer is still running.', lock_HOLD: 'Holding period of the program.', lock_FROZEN: 'Frozen: the customer requested a refund or opened a dispute.', lock_REVIEW: 'Under review by our team.',
  locked_note: 'Commission becomes withdrawable only after the customer’s 72-hour money-back period has ended, so refunded sales are never paid out.', active_aff: 'Active affiliates', reserved_note: 'Reserved amounts are released 90 days after the original payment if no refund or dispute occurs.',
};
type Dict = typeof EN;
const SQ: Dict = {
  nav_overview: 'Përmbledhje', nav_links: 'Linket e mia', nav_team: 'Ekipi im', nav_tree: 'Pema e rrjetit', nav_commissions: 'Komisionet', nav_ranks: 'Rangjet & shpërblimet',
  nav_analytics: 'Analitika', nav_wallet: 'Portofoli', nav_withdrawals: 'Tërheqjet', nav_marketing: 'Materiale marketingu', nav_support: 'Mbështetje', nav_settings: 'Cilësimet',
  partner_dashboard: 'Paneli i partnerit', total_earnings: 'Fitimet totale', available: 'E disponueshme', pending: 'Në pritje', reserved: 'Rezervë', frozen: 'E ngrirë', withdrawn: 'Tërhequr gjithsej',
  processing: 'Në përpunim', personal_sales: 'Shitje personale', team_sales: 'Shitjet e ekipit', invited: 'Të ftuar gjithsej', qualified: 'Partnerë të kualifikuar', rank: 'Rangu aktual',
  direct_rate: 'Komisioni direkt', next_payout: 'Pagesa e ardhshme', daily: 'Ditore', weekly: 'Javore', monthly: 'Mujore', earnings: 'Fitimet', from: 'Nga', to: 'Deri', apply: 'Apliko',
  download_csv: 'Shkarko CSV', your_link: 'Linku yt i referimit', copy: 'Kopjo', copied: 'U kopjua', share: 'Ndaj', qr: 'Kodi QR', product_links: 'Linke për produkte', campaign_links: 'Link me fushatë',
  campaign_name: 'Emri i fushatës (p.sh. telegram, instagram)', build: 'Krijo linkun', custom_code: 'Kod i personalizuar', save: 'Ruaj', under_review_banner: 'Llogaria jote e partnerit është në shqyrtim. Komisionet mbahen deri në përfundim të shqyrtimit. Mund të dërgosh ankesë te Mbështetja.',
  suspended_banner: 'Llogaria jote e partnerit është pezulluar. Mund të dërgosh ankesë te Mbështetja.', empty_comm: 'Ende s’ka komisione. Ndaj linkun tënd për të filluar.', status: 'Statusi', level: 'Niveli',
  product: 'Produkti', sale_date: 'Data e shitjes', rate: 'Përqindja', base: 'Shuma e komisionueshme', amount: 'Komisioni', release: 'Lirimi', reserve: 'Rezerva', id: 'ID', order: 'Porosia', all: 'Të gjitha', filter: 'Filtro',
  min: 'Min €', max: 'Maks €', history: 'Historia', next: 'Tjetra', prev: 'E mëparshme', team_l1: 'Direkt (N1)', team_l2: 'Niveli 2', team_l3: 'Niveli 3', active_members: 'Anëtarë aktivë',
  team_commissions: 'Komisione nga ekipi', search: 'Kërko', joined: 'Anëtarësuar', sales: 'Shitje', your_earnings_from: 'Fitimet e tua prej tyre', expand: 'Hap', clicks: 'Klikime',
  visitors: 'Vizitorë unikë', conversion: 'Konvertimi', revenue: 'Të ardhura të gjeneruara', refund_rate: 'Shkalla e rimbursimeve', network_growth: 'Rritja e rrjetit', product_perf: 'Performanca e produkteve',
  ledger: 'Libri i lëvizjeve', withdraw: 'Kërko tërheqje', withdraw_amount: 'Shuma (EUR)', totp_code: 'Kodi 2FA', min_withdrawal: 'Tërheqja minimale', requirements: 'Kërkesat',
  req_EMAIL: 'Verifiko email-in', req_KYC: 'Plotëso verifikimin e identitetit (Cilësimet)', req_2FA: 'Aktivizo vërtetimin me dy hapa (Cilësimet)', req_PAYOUT: 'Shto destinacionin e pagesës (Cilësimet)',
  req_PAYOUT_HOLD: 'Pritje sigurie pas ndryshimit të detajeve të pagesës (72 orë)', req_RESTRICTED: 'Llogaria ka një kufizim në shqyrtim', req_MIN: 'Bilanci i disponueshëm nën minimumin',
  req_OPEN_REQUEST: 'Ke tashmë një tërheqje të hapur', cancel: 'Anulo', materials_rules: 'Rregullat e marketingut', support_title: 'Mbështetje', appeal: 'Dërgo ankesë', appeal_msg: 'Shpjego situatën',
  send: 'Dërgo', settings_profile: 'Profili', public_name: 'Emri publik (e sheh ekipi yt)', leaderboard_opt: 'Më shfaq në renditjen publike mujore', twofa: 'Vërtetimi me dy hapa',
  twofa_on: 'Aktiv', twofa_setup: 'Skano kodin QR me një aplikacion autentifikimi, pastaj shkruaj kodin 6-shifror.', enable: 'Aktivizo', disable: 'Çaktivizo', kyc: 'Verifikimi i identitetit',
  kyc_upload: 'Ngarko foton e pasaportës ose kartës së identitetit (JPG, PNG ose PDF, maks. 5 MB)', upload: 'Ngarko', payout: 'Destinacioni i pagesës', payout_method: 'Mënyra', payout_value: 'Adresa e portofolit / IBAN',
  payout_note: 'Ndryshimi kërkon kodin 2FA, dërgon njoftim me email dhe ndalon tërheqjet për 72 orë.', leaderboard: 'Renditja mujore', achievements: 'Arritjet',
  next_rank: 'Rangu tjetër', progress: 'Përparimi', remaining: 'Çfarë mbetet', rank_history: 'Historia e rangjeve', or_personal: 'ose shitje personale të verifikuara', none: 'Asnjë',
  pending_qual: 'Në pritje të kualifikimit', withdrawable_from: 'E tërheqshme nga', locked_title: 'Komisione të bllokuara — pse dhe deri kur', next_release: 'Zhbllokimi i radhës',
  lock_INSTALL: 'Në pritje të konfirmimit të instalimit. Afati 72-orësh i kthimit të parave për klientin nis pasi roboti instalohet dhe aktivizohet.',
  lock_WINDOW: 'Afati 72-orësh i kthimit të parave për klientin është ende në fuqi.', lock_HOLD: 'Periudha e pritjes së programit.', lock_FROZEN: 'E ngrirë: klienti kërkoi rimbursim ose hapi kontestim.', lock_REVIEW: 'Në shqyrtim nga ekipi ynë.',
  locked_note: 'Komisioni bëhet i tërheqshëm vetëm pasi mbaron afati 72-orësh i kthimit të parave për klientin, që shitjet e rimbursuara të mos paguhen kurrë.', active_aff: 'Partnerë aktivë', reserved_note: 'Shumat në rezervë lirohen 90 ditë pas pagesës origjinale, nëse s’ka rimbursim ose kontestim.',
};
export async function affLang(): Promise<'en' | 'sq'> { return (await cookies()).get('gg_lang')?.value === 'sq' ? 'sq' : 'en'; }
export async function T() { const l = await affLang(); return { t: l === 'sq' ? SQ : EN, lang: l }; }
export type TDict = Dict;
