/* 1% Albania — header responsive: në ekrane të vogla menuja kthehet në buton (hamburger) me dropdown. */
(function () {
  var BP = 1240; // nën këtë gjerësi shfaqet menuja me buton (tabletët përfshirë)
  var row = document.querySelector('header > div');
  if (!row) return;
  var nav = row.querySelector(':scope > nav');

  // qendërzimi në telefon: faqet e prezantimit (jo pagesa dhe kushtet ligjore, ku teksti majtas lexohet më mirë)
  if (!/^\/(pagesa|terms-of-service|account|admin)/.test(location.pathname)) document.documentElement.classList.add('gg-mc');

  var css = document.createElement('style');
  css.textContent = [
    '#gg-menu-btn{display:none;flex-shrink:0;align-items:center;justify-content:center;width:42px;height:42px;padding:0;border-radius:999px;cursor:pointer;background:#F6F9FE;border:1px solid #DCE5F3;color:#0A1F44;transition:background .2s,border-color .2s}',
    '#gg-menu-btn:hover{background:#EEF3FC;border-color:#C5D3EA}',
    '#gg-menu-btn:focus-visible,#gg-dd a:focus-visible,#gg-lang button:focus-visible{outline:2px solid #1E5EFF;outline-offset:2px}',
    '#gg-menu-btn .bar{display:block;width:18px;height:2px;border-radius:2px;background:currentColor;transition:transform .25s ease,opacity .2s ease}',
    '#gg-menu-btn .bars{display:grid;gap:4px}',
    '#gg-menu-btn[aria-expanded="true"] .bar:nth-child(1){transform:translateY(6px) rotate(45deg)}',
    '#gg-menu-btn[aria-expanded="true"] .bar:nth-child(2){opacity:0}',
    '#gg-menu-btn[aria-expanded="true"] .bar:nth-child(3){transform:translateY(-6px) rotate(-45deg)}',
    '#gg-dd{position:absolute;left:0;right:0;top:calc(100% + 10px);z-index:40;display:grid;gap:4px;padding:10px;border-radius:24px;background:#FFFFFF;border:1px solid #DCE5F3;box-shadow:0 30px 70px -30px #000;opacity:0;transform:translateY(-6px) scale(.98);transform-origin:top center;pointer-events:none;visibility:hidden;transition:opacity .2s ease,transform .2s ease,visibility 0s linear .2s}',
    '#gg-dd.open{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .2s ease,transform .2s ease,visibility 0s}',
    '#gg-dd a.lnk{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:16px;color:#2B3A57;text-decoration:none;font:500 16px Inter,system-ui,sans-serif;transition:background .15s,color .15s}',
    '#gg-dd a.lnk:hover,#gg-dd a.lnk[aria-current="page"]{background:#EEF3FC;color:#0A1F44}',
    '#gg-dd a.lnk::after{content:"";width:7px;height:7px;border-right:1.6px solid #9AA9C2;border-top:1.6px solid #9AA9C2;transform:rotate(45deg);margin-right:4px}',
    '#gg-dd a.cta{margin-top:6px;justify-content:center;text-align:center;width:100%}',
    '@media (max-width:' + BP + 'px){',
    '  header > div{flex-wrap:nowrap!important;position:relative;gap:10px!important}',
    '  header > div > nav{display:none!important}',
    '  #gg-menu-btn{display:inline-flex}',
    '  header > div > #gg-lang, header > div > #gg-lang-m{margin-left:auto}',
    '  header > div > a{min-width:0;flex-shrink:1}',
    '}',
    '@media (min-width:' + (BP + 1) + 'px){#gg-dd{display:none}}',
    // pagesa: "Pagesë e sigurt" mbetet vetëm me ikonën e drynit në telefon
    '@media (max-width:560px){header > div > span{font-size:0!important;gap:0!important}}',
    // ekrane shumë të ngushta: flamujt pa tekst
    '@media (max-width:400px){#gg-lang .gg-lang-t{display:none}#gg-lang button{padding:5px 6px!important}}',
    // logoja ONEPERCENT në telefon: pa nëntitullin, që të mos ngjeshet me flamujt
    '@media (max-width:600px){header > div > a > span:last-child > span.mono{display:none!important}header > div > a img{max-width:100%}}',
    // telefonat më të ngushtë (≈320px): logo më kompakte, pa nëntitull
    '@media (max-width:360px){header{padding-left:10px!important;padding-right:10px!important}header > div{gap:8px!important}header > div > a{gap:8px!important}header > div > a > span:first-child{width:38px!important;height:38px!important;font-size:14px!important;border-radius:12px!important}header > div > a > span:last-child > span:first-child{letter-spacing:2.5px!important;font-size:14px!important}header > div > a > span:last-child > span:last-child{display:none}#gg-menu-btn{width:38px;height:38px}}',
    // rrjeta edhe në kompjuter pak më e lehtë
    '[aria-hidden="true"][style*="linear-gradient(90deg"][style*="background-size"]{opacity:.6}',
    // ───────── HERO: madhësitë për kompjuter / tablet / telefon (tipografi fluide) ─────────
    'h1.disp[style*="clamp("], .af > section:first-child h1{font-weight:800!important;letter-spacing:-0.045em!important;text-wrap:balance;margin-bottom:24px!important;max-width:none}',
    // vetëm titujt me 4 rreshta të detyruar (faqja kryesore) rrjedhin lirshëm → 3 rreshta në kompjuter
    'h1.disp[style*="clamp("]:has(br ~ br) br{display:none}',
    'h1.disp[style*="clamp("] + p, .af > section:first-child .lead{line-height:1.65!important;max-width:520px!important;margin-top:0!important}',
    'p.mono:has(+ h1.disp), .af > section:first-child .kick{letter-spacing:1.5px!important}',
    'h1.disp ~ div:has(> a.btn) > a.btn, .af > section:first-child .cta > .btn{justify-content:center}',
    'section > .wrap:has(h1.disp[style*="clamp("]), .af > section:first-child > .wrap{max-width:1320px!important;margin-inline:auto!important}',
    'section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)) > :nth-child(2){width:100%;max-width:520px;margin-inline:auto}',
    '.af > section:first-child{padding-top:0!important}',
    // kompjuter (>1024px): titulli 68–80px në 3 rreshta, dy kolona të balancuara
    '@media (min-width:1025px){',
    '  h1.disp[style*="clamp("], .af > section:first-child h1{font-size:clamp(68px,5.2vw,80px)!important;line-height:1.05!important}',
    '  h1.disp[style*="clamp("] + p, .af > section:first-child .lead{font-size:18px!important}',
    '  p.mono:has(+ h1.disp), .af > section:first-child .kick{font-size:12px!important}',
    '  h1.disp ~ div:has(> a.btn) > a.btn, .af > section:first-child .cta > .btn{min-height:52px!important}',
    '  section > .wrap:has(h1.disp[style*="clamp("]), .af > section:first-child > .wrap{padding:64px 32px!important}',
    '  section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)){display:grid!important;grid-template-columns:1.15fr 1fr;align-items:center;gap:48px!important}',
    '  h1.disp ~ div[style*="repeat(3"]{margin-top:48px!important}',
    '}',
    // tablet (641–1024px)
    '@media (min-width:641px) and (max-width:1024px){',
    '  h1.disp[style*="clamp("], .af > section:first-child h1{font-size:clamp(52px,6.4vw,60px)!important;line-height:1.05!important}',
    '  h1.disp[style*="clamp("] + p, .af > section:first-child .lead{font-size:17px!important}',
    '  p.mono:has(+ h1.disp), .af > section:first-child .kick{font-size:11px!important}',
    '  h1.disp ~ div:has(> a.btn) > a.btn, .af > section:first-child .cta > .btn{min-height:50px!important}',
    '  section > .wrap:has(h1.disp[style*="clamp("]), .af > section:first-child > .wrap{padding:48px 32px!important}',
    '  h1.disp ~ div[style*="repeat(3"]{margin-top:32px!important}',
    '}',
    '@media (min-width:901px) and (max-width:1024px){ section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)){display:grid!important;grid-template-columns:1.15fr 1fr;align-items:center;gap:32px!important} }',
    '@media (max-width:900px){ section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)){display:grid!important;grid-template-columns:1fr;gap:32px!important} }',
    // ───────── HERO në një ekran (kompjuter/laptop me dy kolona): navbar + gjithë hero-ja brenda 100dvh ─────────
    // gjithçka shkallëzohet sipas lartësisë së dritares (dvh) dhe gjerësisë; në telefon scroll-i mbetet natyral
    '@media (min-width:901px){',
    '  section:has(> .wrap > div > h1.disp[style*="clamp("]):has(> .wrap > :nth-child(2)){min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box}',
    '  section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)){width:100%;padding-top:clamp(14px,3.6dvh,64px)!important;padding-bottom:clamp(14px,3.6dvh,64px)!important}',
    '  h1.disp[style*="clamp("]{font-size:clamp(40px,min(5.2vw,8.1dvh),80px)!important;margin-bottom:clamp(12px,2.5dvh,24px)!important}',
    '  p.mono:has(+ h1.disp[style*="clamp("]){margin-bottom:clamp(10px,2.3dvh,30px)!important;padding-top:clamp(5px,.8dvh,8px)!important;padding-bottom:clamp(5px,.8dvh,8px)!important}',
    '  h1.disp[style*="clamp("] + p{margin-bottom:clamp(16px,3.4dvh,40px)!important}',
    '  h1.disp[style*="clamp("] ~ div:has(> a.btn) > a.btn{min-height:clamp(44px,5.8dvh,52px)!important}',
    '  h1.disp ~ div[style*="repeat(3"]{margin-top:clamp(14px,3.6dvh,48px)!important}',
    '  h1.disp ~ div[style*="repeat(3"] > div{padding:clamp(9px,1.7dvh,18px) clamp(14px,1.4vw,20px)!important}',
    '  h1.disp ~ div[style*="repeat(3"] p.disp{font-size:clamp(19px,2.9dvh,26px)!important}',
    '  h1.disp ~ div[style*="repeat(3"] + p{margin-top:clamp(6px,1.2dvh,12px)!important}',
    // ilustrimi: lartësia e kartës (4:5) + kartat lundruese brenda ekranit
    '  section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)) > :nth-child(2) > div{max-width:min(480px,calc((100dvh - 150px) * .74))!important}',
    '  section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)) > :nth-child(2) > div[style*="max-width: 380px"]{max-width:min(380px,calc((100dvh - 150px) * .74))!important}',
    '}',
    // telefon (≤640px)
    '@media (max-width:640px){',
    '  h1.disp[style*="clamp("], .af > section:first-child h1{font-size:clamp(36px,10.5vw,44px)!important;line-height:1.1!important}',
    '  h1.disp[style*="clamp("] + p, .af > section:first-child .lead{font-size:16px!important}',
    '  p.mono:has(+ h1.disp), .af > section:first-child .kick{font-size:10px!important;letter-spacing:1.1px!important;padding:7px 12px 7px 10px!important}',
    '  h1.disp ~ div:has(> a.btn), .af > section:first-child .cta{display:grid!important;grid-template-columns:1fr;gap:10px!important}',
    '  h1.disp ~ div:has(> a.btn) > a.btn, .af > section:first-child .cta > .btn{width:100%;min-height:52px!important}',
    '  section > .wrap:has(h1.disp[style*="clamp("]), .af > section:first-child > .wrap{padding:32px 24px!important}',
    '  section > .wrap:has(> div > h1.disp[style*="clamp("]):has(> :nth-child(2)){gap:24px!important}',
    '  h1.disp ~ div[style*="repeat(3"]{margin-top:24px!important}',
    '}',
    // ───────── versioni për telefon (≤640px): tipografia, hapësirat, CTA, navigimi ─────────
    '@media (max-width:640px){',
    // hapësira anësore 24px
    '  .wrap{padding-left:24px!important;padding-right:24px!important}',
    '  header{padding-left:12px!important;padding-right:12px!important}',
    // navbar: sticky me blur të lehtë, logo ~15% më e vogël
    '  header > div{-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%);background:#FFFFFFD9!important}',
    '  header > div > a img[src*="logo-mark"]{height:30px!important}',
    '  header > div > a img[src*="logo-word"]{height:11px!important}',
    '  header > div > a{gap:9px!important}',
    // butoni i menusë: të paktën 44 × 44
    '  #gg-menu-btn{width:44px!important;height:44px!important;min-width:44px}',
    // statistikat poshtë butonave (faqja kryesore): numrat brenda kutive
    '  h1.disp ~ div[style*="repeat(3"] > div{padding:14px 10px!important}',
    '  h1.disp ~ div[style*="repeat(3"] p.disp{font-size:clamp(17px,5.4vw,21px)!important;white-space:nowrap}',
    // zgjedhja e periudhës (Rezultatet): 3 butona të barabartë në një rresht
    '  [role="group"]:has(> .tab:nth-of-type(3):last-of-type){display:grid!important;grid-template-columns:repeat(3,1fr);width:100%;border-radius:18px!important}',
    '  [role="group"]:has(> .tab:nth-of-type(3):last-of-type) > .tab{padding:11px 4px!important;font-size:13px!important;text-align:center;white-space:nowrap;border-radius:14px!important}',
    // rrjeta e sfondit më e zbehtë
    '  [aria-hidden="true"][style*="linear-gradient(90deg"][style*="background-size"]{opacity:.3}',
    '}',
    // ───────── TELEFONI: gjithçka në qendër, me të njëjtin kontejner dhe shkallë hapësirash (8/12/16/24/32) ─────────
    '@media (max-width:640px){',
    '  .gg-mc :is(section, footer, .gw main){text-align:center}',
    '  .gg-mc :is(section, footer, .gw main) :is(h1,.gg-mc h2,.gg-mc h3,.gg-mc h4,.gg-mc h5,.gg-mc h6,.gg-mc p,.gg-mc li,.gg-mc dt,.gg-mc dd,.gg-mc label,.gg-mc small,.gg-mc summary,.gg-mc figcaption,.gg-mc blockquote,.gg-mc th,.gg-mc td,.gg-mc caption,.gg-mc div,.gg-mc span,.gg-mc a){text-align:center!important;text-align-last:auto!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="display: flex"]:not([style*="flex-direction: column"]):not(.marquee):not([aria-hidden="true"]),.gg-mc :is(section, footer, .gw main) [style*="display: inline-flex"]{justify-content:center!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="justify-content: space-between"]{justify-content:center!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="align-items: flex-start"]{align-items:center!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="align-self: flex-start"]{align-self:center!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="max-width"]:not(img):not(svg):not(input):not(select):not(textarea):not([style*="position: absolute"]){margin-left:auto!important;margin-right:auto!important}',
    '  .gg-mc :is(section, footer, .gw main) ul,.gg-mc :is(section, footer, .gw main) ol{padding-left:0!important;list-style-position:inside}',
    '  .gg-mc :is(section, footer, .gw main) li[style*="display: flex"]{text-align:left}',
    '  .gg-mc :is(section, footer, .gw main) a.btn,.gg-mc :is(section, footer, .gw main) button.btn{width:100%!important;max-width:100%!important;min-height:52px;justify-content:center!important;text-align:center!important;border-radius:999px!important}',
    '  .gg-mc :is(section, footer, .gw main) div:has(> .btn ~ .btn){display:grid!important;grid-template-columns:1fr!important;gap:12px!important;width:100%!important}',
    '  .gg-mc section:not(:has(h1)):is([style*="padding-top"],[style*="padding-bottom"]),.gg-mc section:not(:has(h1)) > .wrap:is([style*="padding-top"],[style*="padding-bottom"]){padding-top:32px!important;padding-bottom:32px!important}',
    '  .gg-mc footer > .wrap[style*="padding-top"]{padding-top:32px!important}',
    '  .gg-mc :is(section, footer, .gw main) h2{margin-bottom:24px!important}',
    '  .gg-mc :is(section, footer, .gw main) :is(h3,.gg-mc h4){margin-bottom:12px!important}',
    '  .gg-mc :is(section, footer, .gw main) p.mono:has(+ h2),.gg-mc :is(section, footer, .gw main) p.mono:has(+ h3){margin-bottom:12px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="gap: 28px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 32px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 40px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 44px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 48px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 56px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 64px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 72px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 80px"]{gap:24px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="gap: 18px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 20px"],.gg-mc :is(section, footer, .gw main) [style*="gap: 22px"]{gap:16px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="gap: 14px"]{gap:12px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="padding: 72px 56px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 56px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 48px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 40px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 36px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 32px"],.gg-mc :is(section, footer, .gw main) [style*="padding: 28px"]{padding:24px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="margin-top: 40px"]:not(img),.gg-mc :is(section, footer, .gw main) [style*="margin-top: 48px"],.gg-mc :is(section, footer, .gw main) [style*="margin-top: 56px"],.gg-mc :is(section, footer, .gw main) [style*="margin-top: 64px"]{margin-top:24px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="margin-bottom: 28px"],.gg-mc :is(section, footer, .gw main) [style*="margin-bottom: 32px"],.gg-mc :is(section, footer, .gw main) [style*="margin-bottom: 40px"],.gg-mc :is(section, footer, .gw main) [style*="margin: 0 0 32px"],.gg-mc :is(section, footer, .gw main) [style*="margin: 0 0 40px"],.gg-mc :is(section, footer, .gw main) [style*="margin: 0 0 28px"]{margin-bottom:24px!important}',
    '  .gg-mc :is(section, footer, .gw main) div[style*="repeat(3"]{grid-template-columns:repeat(3,minmax(0,1fr))!important}',
    '  .gg-mc :is(section, footer, .gw main) div[style*="repeat(3"] > div{padding:12px 8px!important;min-width:0;text-align:center!important}',
    '  .gg-mc :is(section, footer, .gw main) div[style*="repeat(3"] p.disp{font-size:clamp(17px,5.2vw,21px)!important;white-space:nowrap}',
    '  .gg-mc :is(section, footer, .gw main) [style*="left: -10%"]{left:12px!important}',
    '  .gg-mc :is(section, footer, .gw main) [style*="right: -8%"]{right:12px!important}',
    '  .gg-mc .robot-tabs{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));width:100%;border-radius:20px!important}',
    '  .gg-mc .robot-tabs .tab{padding:10px 2px!important;font-size:12px!important;white-space:nowrap;text-align:center!important;border-radius:14px!important}',
    '  .gg-mc :is(section, footer, .gw main) div:has(> img.bob + img.bob){justify-content:center!important;width:100%}',
    '  .gg-mc :is(section, footer, .gw main) div:has(> img.bob + img.bob) > img.bob{width:min(150px,calc(50% - 7px))!important;height:auto}',
    '  .gg-mc [id^="hapi-"]{flex-direction:column!important;align-items:center!important;gap:12px!important}',
    '  .gg-mc [id^="hapi-"] > .panel{width:100%;margin-bottom:12px!important;padding:24px!important}',
    '  .gg-mc .af section{padding:32px 0!important}',
    '  .gg-mc .af .lead,.gg-mc .af .warn{margin-left:auto!important;margin-right:auto!important}',
    '  .gg-mc .af .card{padding:24px!important;text-align:center}',
    '  .gg-mc .af .lvl{flex-direction:column!important;justify-content:center!important;text-align:center!important;gap:8px!important;padding:16px!important}',
    '  .gg-mc .af .lvl > *{margin:0!important;text-align:center!important}',
    '  .gg-mc .af .cta{display:grid!important;grid-template-columns:1fr;gap:12px!important}',
    '  .gg-mc .af td,.gg-mc .af th{text-align:center!important}',
    '  .gg-mc .af details{text-align:center}',
    '  .gg-mc .gw-card .body,.gg-mc .gw-panel,.gg-mc .gw-box,.gg-mc .gw-empty{text-align:center}',
    '  .gg-mc .gw-meta{flex-direction:column!important;justify-content:center!important;gap:8px!important}',
    '  .gg-mc .gw-prizes,.gg-mc .gw-share{justify-content:center!important}',
    '  .gg-mc .gw-prize{flex-direction:column!important;text-align:center!important;gap:8px!important}',
    '  .gg-mc .gw-prize .qty{margin-left:0!important}',
    '  .gg-mc .gw-win{flex-direction:column!important;text-align:center!important;gap:8px!important}',
    '  .gg-mc .gw-crumb{display:flex!important;justify-content:center}',
    '  .gg-mc footer,.gg-mc footer a{font-family:Inter,system-ui,sans-serif}',
    '  .gg-mc footer :is(nav,div)[style*="display: flex"]{justify-content:center!important;flex-wrap:wrap!important}',
    '  .gg-mc footer nav{display:flex!important;flex-wrap:wrap!important;justify-content:center!important;gap:8px 20px!important}',
    '  .gg-mc footer nav a{display:inline-block;padding:8px 0}',
    '  .gg-mc footer :is(div,nav)[style*="space-between"]{flex-direction:column!important;align-items:center!important;gap:16px!important}',
    '  .gg-mc footer p.disp[aria-hidden="true"]{font-size:15vw!important;text-align:center!important}',
    '  .gg-mc footer .gw-wrap.in{flex-direction:column;justify-content:center;text-align:center}',
    '  .gg-mc div[style*="overflow-x: auto"], .gg-mc div[style*="overflow-x: auto"] *, .gg-mc .af .terms, .gg-mc .af .terms *{text-align:left!important}',
    '  .gg-mc div[style*="overflow-x: auto"] [style*="display: flex"]{justify-content:flex-start!important}',
    '  .gg-mc .wrap{padding-left:max(24px,env(safe-area-inset-left))!important;padding-right:max(24px,env(safe-area-inset-right))!important}',
    '  .gg-mc footer{padding-bottom:env(safe-area-inset-bottom)}',
    '  .gg-mc body{overflow-x:clip}',
    '  .gg-mc :is(section, footer, .gw main) span.mono[style*="display: inline-block"]:first-child{display:table!important;margin-left:auto!important;margin-right:auto!important}',
    '  .gg-mc :is(section, footer, .gw main) p[style*="display: inline-flex"], .gg-mc :is(section, footer, .gw main) span[style*="display: inline-flex"]:only-child{display:flex!important;width:fit-content;max-width:100%;margin-left:auto!important;margin-right:auto!important;justify-content:center!important;flex-wrap:wrap}',
    '  .gg-mc :is(section, footer, .gw main) ul[style*="flex-direction: column"]{align-items:center!important}',
    '  .gg-mc :is(section, footer, .gw main) ul[style*="flex-direction: column"] > li[style*="display: flex"]{text-align:left!important;justify-content:flex-start!important;max-width:100%}',
    '  .gg-mc :is(section, footer, .gw main) ul[style*="flex-direction: column"] > li[style*="display: flex"] > svg{flex:none}',
    '  .gg-mc :is(section, footer, .gw main) a.btn, .gg-mc :is(section, footer, .gw main) button.btn{padding-left:16px!important;padding-right:16px!important;white-space:normal;line-height:1.3}',
    '  .gg-mc .gw-sec h2{justify-content:center!important;flex-wrap:wrap}',
    '  .gg-mc .gw-win > div{flex:1 1 auto;min-width:0}',
    '}',
  ].join('\n');
  document.head.appendChild(css);

  // lidhja "Llogaria" (para butonit kryesor), në të gjitha faqet me menu
  if (nav && !nav.querySelector('a[href="/account"]')) {
    var acc = document.createElement('a');
    acc.href = '/account';
    acc.setAttribute('data-noi18n', '');
    acc.textContent = (window.GG_LANG || 'en') === 'en' ? 'My account' : 'Llogaria';
    acc.style.cssText = 'color: #2B3A57; text-decoration: none; padding: 10px 14px; border-radius: 999px';
    var cta = nav.querySelector('a.btn');
    nav.insertBefore(acc, cta || null);
    if (!nav.querySelector('a[href="/giveaways"]')) {
      var gw = acc.cloneNode(false);
      gw.href = '/giveaways';
      gw.textContent = (window.GG_LANG || 'en') === 'en' ? 'Giveaways' : 'Dhurata';
      if (location.pathname.indexOf('/giveaways') === 0) gw.setAttribute('aria-current', 'page');
      nav.insertBefore(gw, acc);
    }
    if (!nav.querySelector('a[href="/affiliate"]') && location.pathname !== '/affiliate') {
      var af = acc.cloneNode(false);
      af.href = '/affiliate';
      af.textContent = (window.GG_LANG || 'en') === 'en' ? 'Affiliate Program' : 'Programi i partnerëve';
      nav.insertBefore(af, acc);
    }
  }
  // lidhja e programit të partnerëve edhe në fund të çdo faqeje
  var foot = document.querySelector('footer nav') || document.querySelector('footer.gg-legal > div') || document.querySelector('footer div');
  if (foot && !foot.querySelector('a[href="/giveaways"]')) {
    var fg = document.createElement('a');
    fg.href = '/giveaways'; fg.setAttribute('data-noi18n', '');
    fg.textContent = (window.GG_LANG || 'en') === 'en' ? 'Giveaways' : 'Dhurata';
    fg.style.cssText = 'color: #566684; text-decoration: none';
    foot.appendChild(fg);
  }
  if (foot && !foot.querySelector('a[href="/affiliate"]')) {
    var fa = document.createElement('a');
    fa.href = '/affiliate'; fa.setAttribute('data-noi18n', '');
    fa.textContent = (window.GG_LANG || 'en') === 'en' ? 'Affiliate Program' : 'Programi i partnerëve';
    fa.style.cssText = 'color: #566684; text-decoration: none';
    foot.appendChild(fa);
  }

  // pa menu (p.sh. faqja e pagesës): vetëm rregullimet e mësipërme
  if (!nav) return;

  var btn = document.createElement('button');
  btn.id = 'gg-menu-btn';
  btn.type = 'button';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'gg-dd');
  btn.innerHTML = '<span class="bars" aria-hidden="true"><span class="bar"></span><span class="bar"></span><span class="bar"></span></span>';

  var dd = document.createElement('div');
  dd.id = 'gg-dd';
  dd.setAttribute('role', 'menu');

  var lang = window.GG_LANG || 'en';
  function label() { btn.setAttribute('aria-label', btn.getAttribute('aria-expanded') === 'true' ? (lang === 'en' ? 'Close menu' : 'Mbyll menunë') : (lang === 'en' ? 'Open menu' : 'Hap menunë')); }
  label();

  var built = false;
  function build() {
    if (built) return;
    built = true;
    var here = (location.pathname.split('/').pop() || 'index').replace('.html', '') || 'index';
    nav.querySelectorAll('a').forEach(function (a) {
      var n = document.createElement('a');
      n.href = a.getAttribute('href');
      n.textContent = a.textContent.replace(/\s+/g, ' ').trim();
      n.setAttribute('role', 'menuitem');
      if (/\bbtn\b/.test(a.className)) {
        n.className = a.className + ' cta';
        n.setAttribute('style', a.getAttribute('style') || '');
        n.style.width = '100%';
        n.style.justifyContent = 'center';
        n.style.margin = '6px 0 0';
        n.style.boxSizing = 'border-box';
        n.style.maxWidth = '100%';
      } else {
        n.className = 'lnk';
        var target = (n.getAttribute('href') || '').split('#')[0].replace('.html', '');
        if (target && target === here && !(n.getAttribute('href') || '').includes('#')) n.setAttribute('aria-current', 'page');
      }
      if (a.target) n.target = a.target;
      n.addEventListener('click', function () { close(false); });
      dd.appendChild(n);
    });
  }

  function open() {
    build();
    dd.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    label();
    var first = dd.querySelector('a');
    if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 60);
  }
  function close(returnFocus) {
    if (!dd.classList.contains('open')) return;
    dd.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    label();
    if (returnFocus) btn.focus({ preventScroll: true });
  }
  btn.addEventListener('click', function (e) { e.stopPropagation(); dd.classList.contains('open') ? close(false) : open(); });
  document.addEventListener('click', function (e) { if (!dd.contains(e.target) && e.target !== btn) close(false); });
  document.addEventListener('keydown', function (e) {
    if (!dd.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      var items = Array.prototype.slice.call(dd.querySelectorAll('a'));
      var i = items.indexOf(document.activeElement);
      e.preventDefault();
      var next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[next].focus();
    }
  });
  window.addEventListener('resize', function () { if (window.innerWidth > BP) close(false); });

  // butoni i menusë del në fund të rreshtit (djathtas), pas flamujve
  row.appendChild(btn);
  row.appendChild(dd);
  // flamujt shtohen nga i18n.js; nëse shtohen më vonë, mbaje butonin të fundit
  new MutationObserver(function () {
    if (row.lastElementChild !== dd || dd.previousElementSibling !== btn) { row.appendChild(btn); row.appendChild(dd); }
  }).observe(row, { childList: true });
})();
