#!/usr/bin/env python3
"""Ndërton faqen /terms-of-service dhe lib/terms-content.ts nga skedari zyrtar legal/terms-v<version>.html.
Teksti ligjor kopjohet ashtu siç është (pa ndryshime). Për një version të ri: shto skedarin dhe ndrysho VERSION."""
import hashlib, json, re, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
VERSION = '1.0'
DATE_SQ = '12 dhjetor 2026'
src = (ROOT / f'legal/terms-v{VERSION}.html').read_text(encoding='utf-8')
src_sha = hashlib.sha256(src.encode('utf-8')).hexdigest()

def section(id_):
    m = re.search(r'<section id="%s"[^>]*>(.*?)</section>' % id_, src, re.S)
    if not m: sys.exit('section %s missing' % id_)
    return m.group(1).strip()

SQ = section('sq')
AR = section('ar')
AR = re.sub(r'^<a href="#sq">Shqip ↑</a>', '', AR).strip()  # vetëm navigim, jo tekst ligjor
# përkthimi në anglisht (skedar i veçantë, i njëjti strukturë)
src_en = (ROOT / f'legal/terms-v{VERSION}.en.html').read_text(encoding='utf-8')
m = re.search(r'<section id="en"[^>]*>(.*?)</section>', src_en, re.S)
if not m: sys.exit('section en missing')
EN = m.group(1).strip()
en_sha = hashlib.sha256(src_en.encode('utf-8')).hexdigest()

NOTICE = ("By purchasing this product, you acknowledge that change-of-mind refund requests must be submitted within 72 hours of confirmed "
          "installation and activation. A 20% installation and service fee, plus legally non-refundable taxes, may be deducted where permitted "
          "by law. After 72 hours, change-of-mind refund requests will be rejected. Trading involves financial risk and profits are not guaranteed. "
          "Your statutory rights remain unaffected.")
CHECKBOX = "I have read, understood and accepted the Terms of Service, Refund Policy and Trading Risk Disclaimer."
NOTICE_SQ = ("Duke blerë këtë produkt, pranoni se kërkesat për rimbursim për ndryshim mendjeje duhet të dërgohen brenda 72 orëve nga instalimi dhe "
             "aktivizimi i konfirmuar. Një tarifë instalimi dhe shërbimi prej 20%, plus taksat ligjërisht të pakthyeshme, mund të zbritet kur ligji e lejon. "
             "Pas 72 orëve, kërkesat për rimbursim për ndryshim mendjeje refuzohen. Tregtimi përfshin rrezik financiar dhe fitimet nuk garantohen. "
             "Të drejtat tuaja ligjore mbeten të paprekura.")
CHECKBOX_SQ = "Kam lexuar, kuptuar dhe pranuar Kushtet e shërbimit, Politikën e rimbursimit dhe Paralajmërimin për rrezikun e tregtimit."

snapshot = {'version': VERSION, 'date': DATE_SQ, 'source_sha256': src_sha, 'en_source_sha256': en_sha, 'en_html': EN, 'sq_html': SQ, 'ar_html': AR,
            'notice_en': NOTICE, 'checkbox_en': CHECKBOX, 'notice_sq': NOTICE_SQ, 'checkbox_sq': CHECKBOX_SQ}
snap_json = json.dumps(snapshot, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
snap_hash = hashlib.sha256(snap_json.encode('utf-8')).hexdigest()

ts = f"""// GJENERUAR nga scripts/build-terms.py — mos e ndrysho me dorë.
// Burimi zyrtar: legal/terms-v{VERSION}.html (sha256 {src_sha})
export const TERMS_VERSION = {json.dumps(VERSION)};
export const TERMS_DATE = {json.dumps(DATE_SQ)};
export const TERMS_SOURCE_SHA256 = {json.dumps(src_sha)};
export const TERMS_NOTICE_EN = {json.dumps(NOTICE)};
export const TERMS_CHECKBOX_EN = {json.dumps(CHECKBOX)};
export const TERMS_NOTICE_SQ = {json.dumps(NOTICE_SQ, ensure_ascii=False)};
export const TERMS_CHECKBOX_SQ = {json.dumps(CHECKBOX_SQ, ensure_ascii=False)};
/** Kopja e saktë që ruhet për çdo pranim (JSON i renditur). */
export const TERMS_SNAPSHOT_JSON = {json.dumps(snap_json, ensure_ascii=False)};
export const TERMS_SNAPSHOT_SHA256 = {json.dumps(snap_hash)};
"""
(ROOT / 'lib/terms-content.ts').write_text(ts, encoding='utf-8')

LOGO = '''<a href="/" aria-label="1% Albania, kreu" style="display: flex; align-items: center; gap: 11px; text-decoration: none; color: #F4F3F0">
<span class="disp" style="position: relative; display: inline-flex; align-items: center; justify-content: center; width: 42px; height: 42px; border-radius: 13px; background: linear-gradient(145deg, #F0434C, #B3161F); box-shadow: inset 0 1px 0 #FF9AA0, 0 8px 22px -8px #D9262FCC; color: #FFFFFF; font-weight: 800; font-size: 16px; letter-spacing: -0.5px">1%<span style="position: absolute; top: 7px; right: 7px; width: 5px; height: 5px; border-radius: 99px; background: #E9B949"></span></span>
<span style="display: flex; flex-direction: column; line-height: 1.1"><span class="disp" style="font-weight: 700; font-size: 15px; letter-spacing: 4px">ALBANIA</span><span class="mono" style="font-size: 9.5px; color: #8E97A3; letter-spacing: 2.5px">TRADING ROBOTS</span></span>
</a>'''

page = f'''<!doctype html>
<html lang="sq">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kushtet e shërbimit dhe rimbursimit — 1% Albania</title>
<meta name="description" content="Theonepercent · GG BOT — Kushtet e shërbimit dhe rimbursimit (versioni {VERSION}).">
<meta name="terms-version" content="{VERSION}">
<link rel="canonical" href="https://www.oneggbot.com/terms-of-service">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&amp;family=Inter:wght@400;500;600&amp;family=JetBrains+Mono:wght@500;600&amp;family=Noto+Sans+Arabic:wght@400;600;700&amp;display=swap" rel="stylesheet">
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#04060A;color:#F4F3F0;font:16px/1.6 Inter,system-ui,sans-serif}}a{{color:#FF6B72}}a:hover{{color:#FF959A}}
.mono{{font-family:'JetBrains Mono',monospace}}.disp{{font-family:Sora,sans-serif}}
.btn{{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:48px;padding:0 22px;border-radius:999px;font:600 15px Inter,sans-serif;text-decoration:none;border:0;cursor:pointer}}
.btn-red{{background:#D9262F;color:#fff;box-shadow:0 12px 34px -10px #D9262FAA,inset 0 1px 0 #FF8A90}}.btn-red:hover{{background:#E8343D;color:#fff}}
.wrap{{max-width:900px;margin:0 auto;padding:0 20px}}
.panel{{background:linear-gradient(180deg,#0C1017,#080B10);border:1px solid #1A212B;border-radius:32px}}
.tabs{{display:inline-grid;grid-template-columns:repeat(3,auto);gap:4px;padding:5px;border-radius:999px;background:#0B0F15;border:1px solid #1A212B}}
.tabs button{{min-height:44px;padding:0 22px;border-radius:999px;border:0;background:transparent;color:#C6CBD2;font:600 14px Inter,sans-serif;cursor:pointer;transition:background .25s,color .25s}}
.tabs button[aria-selected=true]{{background:#F4F3F0;color:#04060A}}
.tabs button:focus-visible{{outline:2px solid #FF4A53;outline-offset:2px}}
.tabs button[lang=ar]{{font-family:'Noto Sans Arabic',Tahoma,Arial,sans-serif;font-size:15px}}
.legal{{padding:clamp(24px,5vw,56px)}}
.legal h1{{font:800 clamp(28px,4.4vw,44px)/1.1 Sora,sans-serif;letter-spacing:-.03em;margin:0 0 10px;color:#F4F3F0}}
.legal small{{display:block;margin-bottom:22px;color:#8E97A3;font:500 12.5px/1.5 'JetBrains Mono',monospace;letter-spacing:.5px}}
.legal h2{{font:700 19px/1.35 Sora,sans-serif;color:#F4F3F0;margin:2em 0 .5em;break-after:avoid}}
.legal p{{margin:.45em 0 .9em;color:#C6CBD2;font-size:16.5px;line-height:1.75;break-inside:avoid}}
.legal b{{color:#FFFFFF}}
.legal aside{{margin:18px 0;padding:18px 20px;border-radius:18px;background:#0E131A;border:1px solid #1E2631;border-inline-start:3px solid #FF4A53;color:#E6E8EB;line-height:1.7;break-inside:avoid}}
.legal section[lang=ar]{{font-family:'Noto Sans Arabic',Tahoma,Arial,sans-serif;font-size:17.5px}}
.legal section[lang=ar] h1,.legal section[lang=ar] h2{{font-family:'Noto Sans Arabic',Tahoma,Arial,sans-serif;letter-spacing:0}}
.legal section[lang=ar] p{{font-size:17.5px;line-height:1.95}}
.legal section[hidden]{{display:none}}
.summary{{padding:20px 22px;border-radius:22px;background:#0B0F15;border:1px solid #1A212B;color:#C6CBD2;font-size:14.5px;line-height:1.7}}
html.embed header,html.embed footer,html.embed .no-embed{{display:none!important}}html.embed body{{background:#080B10}}html.embed main{{padding-top:12px!important}}
@media (max-width:560px){{.legal p{{font-size:16px}}.tabs{{width:100%}}}}
@media print{{
  body{{background:#fff;color:#111}}header,footer,.tabs,.no-print{{display:none!important}}.panel{{background:#fff;border:0}}
  .legal{{padding:0}}.legal h1,.legal h2,.legal b{{color:#111}}.legal p{{color:#222}}.legal small{{color:#555}}.legal aside{{background:#f3f6f5;color:#111;border-color:#ccc}}
  .legal section[hidden]{{display:block!important;break-before:page}}
}}
</style>
<script>if (/[?&]embed=1/.test(location.search)) document.documentElement.classList.add('embed');</script>
</head>
<body>
<div id="app">
<header style="position: sticky; top: 14px; z-index: 30; padding: 0 16px">
<div style="max-width: 1180px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 8px 8px 14px; border-radius: 999px; background: #0A0D13CC; -webkit-backdrop-filter: blur(18px) saturate(140%); backdrop-filter: blur(18px) saturate(140%); border: 1px solid #1E2631; box-shadow: 0 20px 60px -30px #000">
{LOGO}
<nav style="display: flex; flex-wrap: wrap; gap: 2px; align-items: center; font-size: 14px">
<a href="/#koleksioni" style="padding: 10px 16px; border-radius: 999px; color: #C6CBD2; text-decoration: none">Robotët</a>
<a href="/rezultatet" style="padding: 10px 16px; border-radius: 999px; color: #C6CBD2; text-decoration: none">Rezultatet</a>
<a class="btn btn-red" href="/pagesa" style="min-height: 44px; padding: 0 20px; font-size: 14px; margin-left: 6px">Bli robotin</a>
</nav>
</div>
</header>

<main class="wrap" style="padding-top: 56px; padding-bottom: 72px">
<p class="mono no-embed" style="margin: 0 0 14px; color: #FF6B72; font-size: 12px; font-weight: 600; letter-spacing: 3px">THEONEPERCENT · GG BOT</p>
<div class="no-embed" style="display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; margin-bottom: 18px">
<div class="tabs" role="tablist" aria-label="Gjuha e kushteve" data-noi18n>
<button type="button" role="tab" id="tab-en" aria-controls="en" aria-selected="true" lang="en">English</button>
<button type="button" role="tab" id="tab-sq" aria-controls="sq" aria-selected="false" lang="sq">Shqip</button>
<button type="button" role="tab" id="tab-ar" aria-controls="ar" aria-selected="false" lang="ar">العربية</button>
</div>
<button type="button" class="btn no-print" onclick="window.print()" style="background:#0B0F15;border:1px solid #232B37;color:#F4F3F0;min-height:44px">Printo / PDF</button>
</div>
<article class="panel legal" data-noi18n>
<section id="en" lang="en" role="tabpanel" aria-labelledby="tab-en">
{EN}
</section>
<section id="sq" lang="sq" role="tabpanel" aria-labelledby="tab-sq" hidden>
{SQ}
</section>
<section id="ar" lang="ar" dir="rtl" role="tabpanel" aria-labelledby="tab-ar" hidden>
{AR}
</section>
</article>
</main>

<footer class="gg-legal" style="border-top: 1px solid #10151C">
<div style="max-width: 1180px; margin: 0 auto; padding: 22px 20px 28px; display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; align-items: center; font-size: 13px; color: #6F7883">
<span class="mono">© 2026 THEONEPERCENT · 1% ALBANIA</span>
<a href="/terms-of-service" style="color: #9AA3AE; text-decoration: none">Kushtet e shërbimit &amp; rimbursimit</a>
</div>
</footer>
</div>
<script>
(function () {{
  var tabs = [document.getElementById('tab-en'), document.getElementById('tab-sq'), document.getElementById('tab-ar')];
  function show(l, push) {{
    tabs.forEach(function (t) {{ var on = t.id === 'tab-' + l; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; document.getElementById(t.getAttribute('aria-controls')).hidden = !on; }});
    if (push) try {{ history.replaceState(null, '', location.pathname + location.search.replace(/([?&])lang=[^&]*&?/, '$1').replace(/[?&]$/, '') + '#' + l); }} catch (e) {{}}
  }}
  tabs.forEach(function (t, i) {{
    t.addEventListener('click', function () {{ show(t.id.slice(4), true); }});
    t.addEventListener('keydown', function (e) {{ if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {{ e.preventDefault(); var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); show(n.id.slice(4), true); }} }});
  }});
  // gjuha: ?lang= ose #en/#sq/#ar, përndryshe gjuha e faqes (anglisht si parazgjedhje)
  var qm = location.search.match(/[?&]lang=(en|sq|ar)/), hm = location.hash.match(/^#(en|sq|ar)$/), site = 'en';
  try {{ site = localStorage.getItem('gg_lang') === 'sq' ? 'sq' : 'en'; }} catch (e) {{}}
  var want = (qm && qm[1]) || (hm && hm[1]) || site;
  show(want, false);
}})();
</script>
<script src="/js/i18n.js"></script>
<script src="/js/header.js"></script>
</body>
</html>
'''
(ROOT / 'public/terms-of-service.html').write_text(page, encoding='utf-8')
js = '/* GJENERUAR nga scripts/build-terms.py */\nwindow.GG_TERMS = ' + json.dumps({'version': VERSION,
  'en': {'notice': NOTICE, 'checkbox': CHECKBOX, 'link': 'Terms of Service, Refund Policy and Trading Risk Disclaimer'},
  'sq': {'notice': NOTICE_SQ, 'checkbox': CHECKBOX_SQ, 'link': 'Kushtet e shërbimit, Politikën e rimbursimit dhe Paralajmërimin për rrezikun e tregtimit'}}, ensure_ascii=False) + ';\n'
(ROOT / 'public/js/terms.js').write_text(js, encoding='utf-8')
print('terms', VERSION, 'snapshot', snap_hash[:16], 'source', src_sha[:16])

# SEO-ja e faqes së kushteve
import subprocess
subprocess.run([sys.executable, str(ROOT / 'scripts/build-seo.py')], check=True)
