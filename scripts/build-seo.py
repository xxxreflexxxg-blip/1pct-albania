#!/usr/bin/env python3
"""Vendos SEO-në në çdo faqe publike: titull, përshkrim, Open Graph (Telegram, WhatsApp, Instagram, Facebook,
Snapchat, LinkedIn, Discord), Twitter/X Card, të dhëna të strukturuara për Google (JSON-LD) dhe ikonat.
Ekzekutohet sa herë ndryshojnë tekstet: python3 scripts/build-seo.py (edhe build-terms.py e thërret vetë)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://www.oneggbot.com'
BRAND = '1% Albania'
ORG = {'@type': 'Organization', '@id': SITE + '/#org', 'name': 'Theonepercent', 'alternateName': BRAND, 'url': SITE + '/',
       'logo': {'@type': 'ImageObject', 'url': SITE + '/icon-512.png', 'width': 512, 'height': 512}}
WEBSITE = {'@type': 'WebSite', '@id': SITE + '/#website', 'url': SITE + '/', 'name': BRAND, 'publisher': {'@id': SITE + '/#org'}, 'inLanguage': ['en', 'sq']}

def product(name, sku, desc, price, img, url):
    return {'@type': 'Product', '@id': f'{SITE}/#{sku}', 'name': name, 'sku': sku, 'description': desc, 'image': f'{SITE}/og/{img}.jpg',
            'brand': {'@type': 'Brand', 'name': BRAND}, 'category': 'Software > Trading software (MetaTrader 5 Expert Advisor)',
            'offers': {'@type': 'Offer', 'price': f'{price:.2f}', 'priceCurrency': 'EUR', 'availability': 'https://schema.org/InStock',
                       'url': SITE + url, 'seller': {'@id': SITE + '/#org'}}}

PRODUCTS = [
    product('GG BOT FREE', 'gg-bot-free', 'Free 1-entry gold trading robot (Expert Advisor) for MetaTrader 5 on XAUUSD. Available with an FP Trading MT5 account.', 0, 'free', '/falas'),
    product('GG BOT 4', 'gg-bot-4', '4-entry gold trading robot for MetaTrader 5 on XAUUSD: four daily time-window breakouts with SL, TP and hedge recovery.', 400, 'checkout', '/pagesa'),
    product('GG BOT 10', 'gg-bot-10', '10-entry gold trading robot for MetaTrader 5 on XAUUSD: ten daily time-window breakouts with SL, TP and hedge recovery.', 550, 'checkout', '/pagesa'),
    product('GG SCALPER AL', 'gg-scalper-al', 'Full 20-entry gold trading robot for MetaTrader 5 on XAUUSD: twenty daily time-window breakouts with fixed SL & TP, hedge recovery and fixed lot or % risk.', 800, 'robot', '/robot'),
]

def crumbs(*items):
    return {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + u} for i, (n, u) in enumerate(items)]}

PAGES = {
  'index': dict(path='/', img='home', type='website',
    title='1% Albania — Gold Trading Robots for MetaTrader 5 (XAUUSD)',
    title_sq='1% Albania — Robotë tregtimi për arin në MetaTrader 5',
    desc='Automated gold trading robots for MetaTrader 5. XAUUSD breakouts with SL & TP on every order and hedge recovery. 4 versions from free to €800, set up via Telegram.',
    og_title='Gold trades every day. Our robot does too. | 1% Albania',
    og_desc='MT5 Expert Advisors for XAUUSD: SL & TP on every order, hedge recovery and results with sources. From free to €800 · 72-hour refund window.',
    alt='1% Albania gold trading robot for MetaTrader 5 with SL & TP on every order',
    ld=[ORG, WEBSITE, {'@type': 'ItemList', 'name': 'GG BOT gold trading robots', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'item': p} for i, p in enumerate(PRODUCTS)]}]),
  'rezultatet': dict(path='/rezultatet', img='results', type='website',
    title='GG BOT Results — Profit, Drawdown & Trades | 1% Albania',
    title_sq='Rezultatet e GG BOT — Fitimi, rënia dhe tregtimet | 1% Albania',
    desc='Transparent results for every GG BOT gold robot: profit, maximum drawdown and trades over 30 days, 90 days and 2026, each labelled real, demo or backtest.',
    og_title='Results. With sources. | 1% Albania', og_desc='Profit, max drawdown and trades for every GG BOT gold robot, each labelled real, demo or backtest. Past results do not guarantee future results.',
    alt='GG BOT results: profit, drawdown and trades for every robot',
    ld=[ORG, WEBSITE, {'@type': 'WebPage', 'url': SITE + '/rezultatet', 'name': 'GG BOT Results'}, crumbs(('Home', '/'), ('Results', '/rezultatet'))]),
  'robot': dict(path='/robot', img='robot', type='product', price=800,
    title='GG SCALPER AL — 20-Entry Gold Robot for MT5 | 1% Albania',
    title_sq='GG SCALPER AL — Robot me 20 entry për arin në MT5 | 1% Albania',
    desc='Our full XAUUSD Expert Advisor: 20 time-window breakouts per day, fixed SL & TP, hedge recovery and fixed lot or % risk. €800 one-time, installation via Telegram.',
    og_title='GG SCALPER AL — the full 20-entry gold robot | 1% Albania', og_desc='20 daily XAUUSD breakouts with fixed SL & TP and hedge recovery for MetaTrader 5. €800 one-time · installation via Telegram · 72-hour refund window.',
    alt='GG SCALPER AL, the 20-entry gold trading robot for MetaTrader 5',
    ld=[ORG, WEBSITE, PRODUCTS[3], crumbs(('Home', '/'), ('Robots', '/#koleksioni'), ('GG SCALPER AL', '/robot'))]),
  'pagesa': dict(path='/pagesa', img='checkout', type='website', robots='noindex, follow',
    title='Secure Checkout — Buy a GG BOT Gold Robot | 1% Albania',
    title_sq='Pagesa e sigurt — Bli robotin GG BOT | 1% Albania',
    desc='Choose GG BOT 4, GG BOT 10 or GG SCALPER AL and pay by card, Apple Pay, Google Pay or USDT TRC20. Payments are confirmed automatically.',
    og_title='Secure checkout — GG BOT gold robots | 1% Albania', og_desc='Card, Apple Pay, Google Pay or USDT TRC20. Payment is confirmed automatically and installation help follows on Telegram.',
    alt='Secure checkout for GG BOT gold trading robots',
    ld=[ORG, WEBSITE, crumbs(('Home', '/'), ('Checkout', '/pagesa'))]),
  'falas': dict(path='/falas', img='free', type='website',
    title='GG BOT FREE — Free Gold Trading Robot for MT5 | 1% Albania',
    title_sq='GG BOT FREE — Robot falas për arin në MT5 | 1% Albania',
    desc='Get GG BOT FREE at no cost: open an MT5 account with our partner FP Trading, send us your MT5 ID and we help you install the robot on XAUUSD.',
    og_title='GG BOT FREE — your gold robot, free in 3 steps | 1% Albania', og_desc='Open an MT5 account with our partner, send your MT5 ID and we install GG BOT FREE for you. No payment required.',
    alt='GG BOT FREE, the free gold trading robot for MetaTrader 5',
    ld=[ORG, WEBSITE, PRODUCTS[0], crumbs(('Home', '/'), ('GG BOT FREE', '/falas'))]),
  'terms-of-service': dict(path='/terms-of-service', img='terms', type='website',
    title='Terms of Service & Refund Policy | Theonepercent · 1% Albania',
    title_sq='Kushtet e shërbimit dhe rimbursimit | Theonepercent · 1% Albania',
    desc='GG BOT terms of service and refund policy: 72-hour change-of-mind window after activation, 20% installation fee and trading risk disclaimer. English, Albanian, Arabic.',
    og_title='Terms of Service & Refund Policy | Theonepercent', og_desc='72-hour change-of-mind window after activation, 20% installation fee and trading risk disclaimer. Available in English, Albanian and Arabic.',
    alt='Theonepercent Terms of Service and Refund Policy',
    ld=[ORG, WEBSITE, {'@type': 'WebPage', 'url': SITE + '/terms-of-service', 'name': 'Terms of Service & Refund Policy', 'inLanguage': ['en', 'sq', 'ar']}, crumbs(('Home', '/'), ('Terms of Service', '/terms-of-service'))]),
}

esc = lambda s: s.replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')

def block(c):
    url = SITE + c['path']; img = f"{SITE}/og/{c['img']}.jpg"
    t = [
      f'<meta name="description" content="{esc(c["desc"])}">',
      f'<meta name="robots" content="{c.get("robots", "index, follow, max-image-preview:large, max-snippet:-1")}">',
      f'<link rel="canonical" href="{url}">',
      f'<meta name="title-sq" content="{esc(c["title_sq"])}">',
      '<meta name="theme-color" content="#04060A">',
      f'<meta name="application-name" content="{BRAND}">',
      f'<meta name="apple-mobile-web-app-title" content="{BRAND}">',
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
      '<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">',
      '<link rel="manifest" href="/site.webmanifest">',
      # Open Graph: Telegram, WhatsApp, Instagram, Facebook, Snapchat, LinkedIn, Discord, iMessage, Slack
      f'<meta property="og:type" content="{c["type"]}">',
      f'<meta property="og:site_name" content="{BRAND}">',
      f'<meta property="og:title" content="{esc(c["og_title"])}">',
      f'<meta property="og:description" content="{esc(c["og_desc"])}">',
      f'<meta property="og:url" content="{url}">',
      f'<meta property="og:image" content="{img}">',
      f'<meta property="og:image:secure_url" content="{img}">',
      '<meta property="og:image:type" content="image/jpeg">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      f'<meta property="og:image:alt" content="{esc(c["alt"])}">',
      '<meta property="og:locale" content="en_US">',
      '<meta property="og:locale:alternate" content="sq_AL">',
    ]
    if c['type'] == 'product':
        t += [f'<meta property="product:price:amount" content="{c["price"]:.2f}">', '<meta property="product:price:currency" content="EUR">', '<meta property="product:availability" content="in stock">']
    t += [  # X (Twitter)
      '<meta name="twitter:card" content="summary_large_image">',
      f'<meta name="twitter:title" content="{esc(c["og_title"])}">',
      f'<meta name="twitter:description" content="{esc(c["og_desc"])}">',
      f'<meta name="twitter:image" content="{img}">',
      f'<meta name="twitter:image:alt" content="{esc(c["alt"])}">',
    ]
    ld = json.dumps({'@context': 'https://schema.org', '@graph': c['ld']}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    t.append(f'<script type="application/ld+json">{ld}</script>')
    return '<!-- SEO:BEGIN (scripts/build-seo.py) -->\n' + '\n'.join(t) + '\n<!-- SEO:END -->'

for name, c in PAGES.items():
    f = ROOT / 'public' / f'{name}.html'
    s = f.read_text(encoding='utf-8')
    s = re.sub(r'\n?<!-- SEO:BEGIN.*?<!-- SEO:END -->', '', s, flags=re.S)
    # hiq etiketat e vjetra që tani i menaxhon blloku
    s = re.sub(r'\n?<link rel="canonical"[^>]*>', '', s)
    s = re.sub(r'\n?<meta name="description"[^>]*>', '', s)
    s = re.sub(r'\n?<link rel="icon"[^>]*>', '', s)
    s = re.sub(r'<title>.*?</title>', f'<title>{esc(c["title"])}</title>', s, count=1, flags=re.S)
    s = re.sub(r'<html lang="[a-z]+"', '<html lang="en"', s, count=1)
    s = s.replace(f'<title>{esc(c["title"])}</title>', f'<title>{esc(c["title"])}</title>\n' + block(c), 1)
    f.write_text(s, encoding='utf-8')
    print('seo', name, len(c['title']), 'chars title,', len(c['desc']), 'chars desc')
