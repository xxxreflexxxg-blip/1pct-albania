/* Faqja /affiliate: tekste në anglisht/shqip sipas zgjedhjes së vizitorit, rregullat reale nga serveri dhe kalkulatori. */
(function () {
  var lang = 'en'; try { lang = localStorage.getItem('gg_lang') === 'sq' ? 'sq' : 'en'; } catch (e) {}
  var T = {
    en: {
      kick: 'THE 1% PARTNERS · FREE TO JOIN', hero: 'Share a robot you believe in. Earn on every genuine sale.',
      hero_sub: 'Recommend GG BOT gold trading robots with your personal link and earn commission on verified sales to real customers. No fees, no purchase required, no payments for recruiting.',
      cta_join: 'Become a Partner', cta_dash: 'Affiliate Dashboard',
      how_k: 'HOW IT WORKS', how_h: 'Four simple steps',
      steps: [['1', 'Join for free', 'Create your account, verify your email and accept the partner terms. Approval is instant for ordinary applications.'], ['2', 'Share your link', 'Get a unique link, QR code, product links and campaign tracking for every channel.'], ['3', 'Customers buy', 'When a new customer buys within 30 days of their first click on your link, the sale is attributed to you.'], ['4', 'Get paid', 'Commissions are confirmed on the server after payment and unlock once the customer’s 72-hour money-back period has ended (it starts when the robot is installed). Withdraw from €100.']],
      com_k: 'COMMISSION STRUCTURE', com_h: 'Clear, capped and transparent', com_sub: 'Commission is calculated on the server from the confirmed payment, in whole cents.',
      l1: 'Level 1 — Direct sales', l1d: 'Customers you refer directly', l2: 'Level 2 — Indirect sales', l2d: 'Genuine retail sales made directly by partners you invited', l3: 'Level 3 — Extended team', l3d: 'Genuine retail sales by partners your invitees invited',
      active: 'ACTIVE', notyet: 'NOT ACTIVE YET', notyet_d: 'Pending regulatory and payment-provider approval',
      com_rules: 'We never pay for sign-ups or recruiting. Only genuine sales to independent customers qualify. No more than three levels per sale, unused percentages stay with the company, one person cannot earn twice on a sale, and own purchases never earn commission. Maximum combined commission: ',
      rank_k: 'RANKS', rank_h: 'Grow your direct rate', rank_sub: 'Ranks are recalculated monthly. Reach a rank through qualified direct partners or through your own verified sales — recruiting is never required. Higher ranks apply only to future sales.',
      th_rank: 'Rank', th_q: 'Qualified direct partners', th_p: 'or personal sales (90 days)', th_rate: 'Direct commission',
      calc_k: 'EARNINGS CALCULATOR', calc_h: 'Estimate your direct commission', c_robot: 'Robot', c_sales: 'Verified sales per month', c_rank: 'Your rank', c_month: 'Estimated monthly commission',
      c_note: 'Illustration only, based on direct sales and current rules. Actual earnings depend on genuine customer purchases, refunds and eligibility. Nothing here is a promise of income.',
      faq_h: 'Frequently asked questions',
      faqs: [['Does it cost anything to join?', 'No. Joining is free, no product purchase is required and we never charge partners.'], ['Do I earn for inviting other partners?', 'No. Invitations alone never earn money. When additional levels are enabled, you earn only from genuine sales made by partners you invited — never from their registration.'], ['How long does a referral last?', 'A customer is attributed to the first valid partner link they clicked, for 30 days. Later links do not replace it.'], ['When is commission paid?', 'After the payment is confirmed, the commission stays locked until the customer’s 72-hour money-back period has ended. That period starts when the robot is installed and activated, so a sale on the 13th is usually withdrawable around the 17th. Then 90% becomes available and 10% is released 90 days after the payment. Your dashboard shows the exact unlock date for every sale. Withdrawals are reviewed and processed on Fridays.'], ['What happens with refunds?', 'Refund requests and disputes freeze the commission; refunds and lost chargebacks reverse it across all levels.'], ['Can I buy through my own link?', 'No. Own purchases and purchases by other partners never earn commission.'], ['What do I need to withdraw?', 'A verified email, identity verification, two-factor authentication, a verified payout destination (USDT TRC20 or IBAN) and at least €100 available.']],
      terms_k: 'AFFILIATE TERMS & CONDITIONS', terms_h: 'Program terms', terms_ver: 'Version ',
      stat1: 'Direct commission from', stat2: 'Attribution window', stat3: 'Minimum withdrawal', stat4: 'Joining fee', days: 'days', free: 'Free',
    },
    sq: {
      kick: 'THE 1% PARTNERS · ANËTARËSIM FALAS', hero: 'Ndaj një robot që i beson. Fito nga çdo shitje e vërtetë.',
      hero_sub: 'Rekomando robotët GG BOT për tregtimin e arit me linkun tënd personal dhe fito komision nga shitjet e verifikuara te klientë realë. Pa tarifa, pa blerje të detyrueshme, pa pagesa për rekrutim.',
      cta_join: 'Bëhu partner', cta_dash: 'Paneli i partnerit',
      how_k: 'SI FUNKSIONON', how_h: 'Katër hapa të thjeshtë',
      steps: [['1', 'Anëtarësohu falas', 'Krijo llogarinë, verifiko email-in dhe prano kushtet. Miratimi është i menjëhershëm për aplikimet e zakonshme.'], ['2', 'Ndaj linkun', 'Merr një link unik, kod QR, linke për produkte dhe gjurmim fushatash për çdo kanal.'], ['3', 'Klientët blejnë', 'Kur një klient i ri blen brenda 30 ditëve nga klikimi i parë në linkun tënd, shitja të atribuohet ty.'], ['4', 'Merr pagesën', 'Komisionet konfirmohen në server pas pagesës dhe zhbllokohen pasi mbaron afati 72-orësh i kthimit të parave për klientin (nis kur instalohet roboti). Tërheqje nga €100.']],
      com_k: 'STRUKTURA E KOMISIONIT', com_h: 'E qartë, e kufizuar dhe transparente', com_sub: 'Komisioni llogaritet në server nga pagesa e konfirmuar, në cent të plotë.',
      l1: 'Niveli 1 — Shitje direkte', l1d: 'Klientët që i referon drejtpërdrejt', l2: 'Niveli 2 — Shitje indirekte', l2d: 'Shitje reale të bëra drejtpërdrejt nga partnerët që ke ftuar', l3: 'Niveli 3 — Ekipi i zgjeruar', l3d: 'Shitje reale nga partnerët e ftuar nga të ftuarit e tu',
      active: 'AKTIV', notyet: 'ENDE JO AKTIV', notyet_d: 'Në pritje të miratimit ligjor dhe të ofruesit të pagesave',
      com_rules: 'Nuk paguajmë kurrë për regjistrime apo rekrutim. Kualifikohen vetëm shitjet e vërteta te klientë të pavarur. Jo më shumë se tre nivele për shitje, përqindjet e papërdorura mbeten te kompania, një person nuk fiton dy herë nga e njëjta shitje dhe blerjet e veta nuk japin komision. Komisioni maksimal i kombinuar: ',
      rank_k: 'RANGJET', rank_h: 'Rrit përqindjen tënde direkte', rank_sub: 'Rangjet rillogariten çdo muaj. Arrin një rang me partnerë direktë të kualifikuar ose me shitjet e tua të verifikuara — rekrutimi nuk kërkohet kurrë. Rangu më i lartë vlen vetëm për shitjet e ardhshme.',
      th_rank: 'Rangu', th_q: 'Partnerë direktë të kualifikuar', th_p: 'ose shitje personale (90 ditë)', th_rate: 'Komisioni direkt',
      calc_k: 'KALKULATORI', calc_h: 'Vlerëso komisionin tënd direkt', c_robot: 'Roboti', c_sales: 'Shitje të verifikuara në muaj', c_rank: 'Rangu yt', c_month: 'Komisioni mujor i vlerësuar',
      c_note: 'Vetëm ilustrim, bazuar te shitjet direkte dhe rregullat aktuale. Fitimet reale varen nga blerjet e vërteta, rimbursimet dhe kushtet. Asgjë këtu nuk është premtim fitimi.',
      faq_h: 'Pyetjet e shpeshta',
      faqs: [['A kushton diçka anëtarësimi?', 'Jo. Anëtarësimi është falas, nuk kërkohet blerje dhe nuk u marrim asnjë tarifë partnerëve.'], ['A fitoj për ftesën e partnerëve të tjerë?', 'Jo. Ftesat vetë nuk sjellin para. Kur aktivizohen nivelet shtesë, fiton vetëm nga shitjet e vërteta të partnerëve që ke ftuar — kurrë nga regjistrimi i tyre.'], ['Sa zgjat një referim?', 'Klienti i atribuohet linkut të parë të vlefshëm që klikoi, për 30 ditë. Linket e mëvonshme nuk e zëvendësojnë.'], ['Kur paguhet komisioni?', 'Pas konfirmimit të pagesës, komisioni mbetet i bllokuar derisa të mbarojë afati 72-orësh i kthimit të parave për klientin. Afati nis kur roboti instalohet dhe aktivizohet, ndaj një shitje më 13 zakonisht tërhiqet rreth datës 17. Pastaj 90% bëhet e disponueshme dhe 10% lirohet 90 ditë pas pagesës. Paneli tregon datën e saktë për çdo shitje. Tërheqjet shqyrtohen dhe kryhen të premteve.'], ['Çfarë ndodh me rimbursimet?', 'Kërkesat për rimbursim dhe kontestimet e ngrijnë komisionin; rimbursimet dhe kontestimet e humbura e kthejnë në të gjitha nivelet.'], ['A mund të blej me linkun tim?', 'Jo. Blerjet e tua dhe të partnerëve të tjerë nuk japin komision.'], ['Çfarë më duhet për tërheqje?', 'Email i verifikuar, verifikim identiteti, vërtetim me dy hapa, destinacion pagese i verifikuar (USDT TRC20 ose IBAN) dhe të paktën €100 të disponueshme.']],
      terms_k: 'KUSHTET E PROGRAMIT', terms_h: 'Kushtet e partnerëve', terms_ver: 'Versioni ',
      stat1: 'Komision direkt nga', stat2: 'Periudha e atribuimit', stat3: 'Tërheqja minimale', stat4: 'Tarifa e anëtarësimit', days: 'ditë', free: 'Falas',
    },
  }[lang];
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pct = function (bps) { return (bps / 100).toLocaleString(lang === 'sq' ? 'sq-AL' : 'en-IE', { maximumFractionDigits: 2 }) + '%'; };
  var eur = function (c) { return '€' + (c / 100).toLocaleString(lang === 'sq' ? 'de-DE' : 'en-IE', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  document.querySelectorAll('[data-t]').forEach(function (el) { var k = el.getAttribute('data-t'); if (T[k] && typeof T[k] === 'string') el.textContent = T[k]; });
  document.getElementById('steps').innerHTML = T.steps.map(function (s) { return '<div class="card"><div class="num gold">' + s[0] + '</div><h3>' + esc(s[1]) + '</h3><p>' + esc(s[2]) + '</p></div>'; }).join('');
  document.getElementById('faqs').innerHTML = T.faqs.map(function (f) { return '<details><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>'; }).join('');
  var terms = window.GG_AFF_TERMS || { en: [], sq: [], version: '' };
  document.getElementById('terms-ver').textContent = T.terms_ver + terms.version;
  document.getElementById('termsbox').innerHTML = (terms[lang] || terms.en).map(function (s) { return '<h4>' + esc(s[0]) + '</h4><p>' + esc(s[1]) + '</p>'; }).join('');
  var COLORS = { BRONZE: '#C08457', SILVER: '#2B3A57', GOLD: '#0B8BD9', PLATINUM: '#0EA5E9', DIAMOND: '#1E5EFF', LEGEND: '#1E5EFF' };
  fetch('/api/aff/config').then(function (r) { return r.json(); }).then(function (c) {
    document.getElementById('stats').innerHTML = [[T.stat1, pct(c.ranks[0].rateBps)], [T.stat2, c.attributionDays + ' ' + T.days], [T.stat3, eur(c.minWithdrawalCents)], [T.stat4, T.free]]
      .map(function (s) { return '<div class="card"><p>' + esc(s[0]) + '</p><div class="num">' + esc(s[1]) + '</div></div>'; }).join('');
    var lv = [[T.l1, T.l1d, pct(c.ranks[0].rateBps) + '–' + pct(c.ranks[5].rateBps), true], [T.l2, T.l2d, pct(c.l2Planned), c.l2 > 0], [T.l3, T.l3d, pct(c.l3Planned), c.l3 > 0]];
    document.getElementById('levels').innerHTML = lv.map(function (l) {
      return '<div class="lvl"><div class="num gold" style="min-width:120px;font-size:26px">' + l[2] + '</div><div style="flex:1"><b>' + esc(l[0]) + '</b><div style="color:#566684;font-size:14px">' + esc(l[3] ? l[1] : l[1] + ' — ' + T.notyet_d) + '</div></div><span class="tag' + (l[3] ? '' : ' off') + '">' + (l[3] ? T.active : T.notyet) + '</span></div>';
    }).join('');
    document.querySelector('[data-t=com_rules]').textContent = T.com_rules + pct(c.maxTotalBps) + '.';
    document.getElementById('rankrows').innerHTML = c.ranks.map(function (r) {
      return '<tr><td><span class="badge"><i style="background:' + COLORS[r.rank] + '"></i>' + r.rank + '</span></td><td class="mono">' + r.minQualified + '+</td><td class="mono">' + r.minPersonalSales + '+</td><td class="mono gold">' + pct(r.rateBps) + '</td></tr>';
    }).join('');
    var rs = document.getElementById('c-robot'), rk = document.getElementById('c-rank'), sl = document.getElementById('c-sales');
    rs.innerHTML = c.robots.map(function (r) { return '<option value="' + r.price_cents + '">' + esc(r.name) + ' — ' + eur(r.price_cents) + '</option>'; }).join('');
    rk.innerHTML = c.ranks.map(function (r) { return '<option value="' + r.rateBps + '">' + r.rank + ' — ' + pct(r.rateBps) + '</option>'; }).join('');
    var calc = function () {
      var price = Number(rs.value) || 0, n = Number(sl.value) || 0, rate = Number(rk.value) || 0;
      var base = Math.floor(price * (10000 - (c.taxBps || 0)) / 10000), per = Math.floor(base * rate / 10000);
      document.getElementById('c-sales-v').textContent = n;
      document.getElementById('c-out').textContent = eur(per * n);
      document.getElementById('c-detail').textContent = n + ' × ' + eur(per) + ' (' + pct(rate) + ')';
    };
    [rs, rk, sl].forEach(function (el) { el.addEventListener('input', calc); });
    calc();
  }).catch(function () {});
})();
