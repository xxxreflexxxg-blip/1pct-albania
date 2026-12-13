// Adresa zyrtare e faqes për linket në email-e, Telegram dhe ridrejtimet e pagesës.
// Nuk merret kurrë nga adresa ku është hapur paneli (p.sh. *.vercel.app), që klientët të shohin gjithmonë domain-in e saktë.
export const CANONICAL_SITE = 'https://www.oneggbot.com';
export function siteUrl() {
  return (process.env.PUBLIC_SITE_URL || CANONICAL_SITE).replace(/\/$/, '');
}
