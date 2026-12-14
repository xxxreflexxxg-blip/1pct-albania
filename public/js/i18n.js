/* 1% Albania — gjuha e faqes: anglisht (parazgjedhur) ose shqip.
   Faqet janë shkruar në shqip; ky skript i kthen në anglisht dhe mban zgjedhjen e vizitorit. */
(function () {
  var KEY = 'gg_lang';
  var lang = 'en';
  try { lang = localStorage.getItem(KEY) === 'sq' ? 'sq' : 'en'; } catch (e) {}
  window.GG_LANG = lang;
  try { document.cookie = 'gg_lang=' + lang + '; path=/; max-age=31536000; samesite=lax'; } catch (e) {}
  document.documentElement.lang = lang === 'en' ? 'en' : 'sq';

  var page = (location.pathname.split('/').pop() || 'index').replace('.html', '') || 'index';

  var D = {
    // --- header / footer / të përbashkëta ---
    'TRADING ROBOTS': 'TRADING ROBOTS',
    'Robotët': 'Robots',
    'Rezultatet': 'Results',
    'Pse 1%': 'Why 1%',
    'Bli robotin': 'Buy the robot',
    'Si funksionon': 'How it works',
    'Telegram': 'Telegram',
    'Kushtet': 'Terms',
    '1% Albania, kreu': '1% Albania, home',
    'PAGESË E SIGURT': 'SECURE PAYMENT',
    'Falas': 'Free',
    'Falas.': 'Free.',
    'dhe': 'and',
    'Jan': 'Jan', 'Mar': 'Mar', 'Maj': 'May', 'Kor': 'Jul', 'Sht': 'Sep', 'Nën': 'Nov',
    'JAN': 'JAN', 'SHK': 'FEB', 'MAR': 'MAR', 'PRI': 'APR', 'MAJ': 'MAY', 'QER': 'JUN', 'KOR': 'JUL', 'GSH': 'AUG', 'SHT': 'SEP', 'TET': 'OCT', 'NËN': 'NOV', 'DHJ': 'DEC', 'DHJ*': 'DEC*',

    // --- titujt e faqeve ---
    '1% Albania — Robotë tregtimi për arin': '1% Albania — Gold trading robots',
    'Rezultatet — 1% Albania': 'Results — 1% Albania',
    'Pagesa — 1% Albania': 'Checkout — 1% Albania',
    'GG BOT FREE — Merre falas': 'GG BOT FREE — Get it free',

    // --- kreu (index) ---
    'EXPERT ADVISOR · METATRADER 5 · XAUUSD': 'EXPERT ADVISOR · METATRADER 5 · XAUUSD',
    'Ari': 'Gold', 'tregton': 'trades', 'çdo': 'every', 'ditë.': 'day.', 'ynë': 'robot', 'gjithashtu.': 'does too.',
    'SL dhe TP në çdo urdhër, hedge për rikuperim. Ti zgjedh vetëm lot-in. Pjesën tjetër e bën roboti.': 'SL and TP on every order, hedge for recovery. You only choose the lot size. The robot does the rest.',
    'Zgjidh robotin': 'Choose your robot',
    'Krahaso robotët': 'Compare robots',
    'Shiko rezultatet': 'See the results',
    'fitim neto': 'net profit',
    'tregtime fituese': 'winning trades',
    'tregtime': 'trades',
    'BALANCA · 2026': 'BALANCE · 2026',
    'MUAJ POZITIVË': 'POSITIVE MONTHS',
    'BREAKOUT NË DRITARE KOHORE': 'TIME-WINDOW BREAKOUTS',
    'SL & TP NË ÇDO URDHËR': 'SL & TP ON EVERY ORDER',
    'HEDGE PËR RIKUPERIM': 'HEDGE FOR RECOVERY',
    'LOT FIKS OSE % RREZIKU': 'FIXED LOT OR % RISK',
    'REZULTATE ME BURIM': 'RESULTS WITH SOURCES',
    'INSTALIM NË TELEGRAM': 'INSTALLATION VIA TELEGRAM',
    'RREZIKU PËR TREGTIM': 'RISK PER TRADE',
    '01 / KOLEKSIONI': '01 / THE COLLECTION',
    'Një motor.': 'One engine.',
    'Katër robotë.': 'Four robots.',
    'VERSIONI I PLOTË': 'FULL VERSION',
    'FALAS · PËR TESTIM': 'FREE · FOR TESTING',
    'FILLESTAR': 'STARTER',
    'I AVANCUAR': 'ADVANCED',
    'Të 20 dritaret e tregtimit. Ky është versioni i testuar në backtest-in e 2026.': 'All 20 trading windows. This is the version tested in the 2026 backtest.',
    'Një dritare tregtimi. Mënyra më e mirë për ta provuar motorin në llogarinë tënde demo.': 'One trading window. The best way to try the engine on your demo account.',
    'Katër dritare tregtimi gjatë ditës, secila me SL, TP dhe hedge të vetin.': 'Four trading windows during the day, each with its own SL, TP and hedge.',
    'Dhjetë dritare tregtimi për më shumë mundësi çdo ditë në ar.': 'Ten trading windows for more opportunities in gold every day.',
    'ÇIFTI': 'PAIR',
    'PLATFORMA': 'PLATFORM',
    'SL dhe TP në çdo urdhër, hedge për rikuperim': 'SL and TP on every order, hedge for recovery',
    'Lot fiks ose % e balancës': 'Fixed lot or % of balance',
    'Ndihmë për instalim në Telegram': 'Installation help on Telegram',
    '02 / PSE 1% ALBANIA': '02 / WHY 1% ALBANIA',
    'Ndërtuar për disiplinë.': 'Built for discipline.',
    'Jo për premtime.': 'Not for promises.',
    'Shifra me burim.': 'Numbers with sources.',
    'Çdo rezultat tregon nëse vjen nga llogari reale, demo apo backtest, me datën e përditësimit.': 'Every result shows whether it comes from a real account, demo or backtest, with the date it was updated.',
    'profit factor': 'profit factor',
    'rënia maks.': 'max. drawdown',
    'Tregeti me rregulla': 'Rule-based trading',
    'Çdo urdhër ka SL dhe TP.': 'Every order has an SL and TP.',
    'Faleminderit! Hap MT5 dhe të udhëzojmë hap pas hapi për instalimin.': 'Thank you! Open MT5 and we will guide you step by step through the installation.',
    'Instalim në Telegram': 'Installation via Telegram',
    'Pas pagesës merr email me numrin e porosisë dhe linkun për ndihmë direkte.': 'After payment you get an email with your order number and a link for direct help.',
    'Lot fiks': 'Fixed lot',
    '% rreziku': '% risk',
    'LOT FIKS': 'FIXED LOT',
    'Një cilësim i vetëm': 'A single setting',
    'Zgjedh lot fiks ose % të balancës. Oraret, SL, TP dhe hedge janë të rregulluara në kod.': 'Choose a fixed lot or % of balance. Schedules, SL, TP and hedge are set in the code.',
    '03 / SI FUNKSIONON': '03 / HOW IT WORKS',
    'Tre hapa.': 'Three steps.',
    'Pa komplikime.': 'No complications.',
    'Zgjidh': 'Choose',
    'Krahaso rezultatet dhe zgjidh sa entry të duhen.': 'Compare the results and choose how many entries you need.',
    'Paguaj': 'Pay',
    'Emri, email-i dhe Telegrami, pastaj pagesa e sigurt.': 'Name, email and Telegram, then secure payment.',
    'Tregto': 'Trade',
    'Instalo me ndihmën tonë në Telegram dhe lëre robotin të punojë.': 'Install with our help on Telegram and let the robot work.',
    'Fillo sot.': 'Start today.',
    'Testo GG BOT FREE në llogarinë tënde demo. Kur je gati, kalo te versioni i plotë me 20 entry.': 'Test GG BOT FREE on your demo account. When you are ready, move to the full version with 20 entries.',
    'Merre falas': 'Get it free',
    'Paralajmërim rreziku: tregtimi i arit dhe produkteve me levë ka rrezik të lartë dhe mund të çojë në humbjen e të gjithë kapitalit. Rezultatet e kaluara, sidomos ato të backtest-it, nuk garantojnë rezultate në të ardhmen. Asgjë në këtë faqe nuk është këshillë financiare.': 'Risk warning: trading gold and leveraged products carries a high level of risk and may result in the loss of all your capital. Past results, especially backtest results, do not guarantee future results. Nothing on this site is financial advice.',
    'Skemë: çmimi lëviz brenda range-it dhe del mbi të, ku hapet urdhri me SL dhe TP': 'Diagram: price moves inside the range and breaks above it, where the order opens with SL and TP',
    'Mënyra e lot-it': 'Lot mode',
    'Përshëndetje, porosia ime është #GG-1042': 'Hi, my order is #GG-1042',

    // --- rezultatet ---
    'Rezultate.': 'Results.', 'Me': 'With', 'burim.': 'sources.',
    'Çdo robot ka rreshtin e vet. Zgjidh periudhën dhe shiko fitimin, rënien maksimale dhe tregtimet. Pranë çdo shifre shkruhet nëse vjen nga llogari reale, demo apo backtest.': 'Each robot has its own row. Choose the period and see the profit, maximum drawdown and trades. Next to every number it says whether it comes from a real account, demo or backtest.',
    '30 ditët e fundit': 'Last 30 days',
    '90 ditët e fundit': 'Last 90 days',
    'Viti 2026': 'Year 2026',
    '30 DITËT E FUNDIT': 'LAST 30 DAYS',
    '90 DITËT E FUNDIT': 'LAST 90 DAYS',
    'VITI 2026': 'YEAR 2026',
    'ENDE PA REZULTATE': 'NO RESULTS YET',
    'ROBOTI': 'ROBOT',
    'FITIMI / HUMBJA': 'PROFIT / LOSS',
    'RËNIA MAKS.': 'MAX. DRAWDOWN',
    'TREGTIME': 'TRADES',
    'BURIMI': 'SOURCE',
    'PËRDITËSUAR': 'UPDATED',
    'VERIFIKIMI': 'VERIFICATION',
    'KLIKO NJË ROBOT PËR TË DHËNAT E PLOTA MË POSHTË': 'CLICK A ROBOT FOR THE FULL DETAILS BELOW',
    'Faqja e robotit': 'Robot page',
    'BALANCA (USD)': 'BALANCE (USD)',
    'FITIMI NETO': 'NET PROFIT',
    'FITUESE': 'WINNING',
    'DITË TREGTIMI': 'TRADING DAYS',
    'FITIMI ÇDO MUAJ · 2026 (USD)': 'MONTHLY PROFIT · 2026 (USD)',
    'Fitimi në % llogaritet mbi balancën në fillim të periudhës. Çdo test fillon me depozitë $1,000; lot-i i secilit robot shfaqet te LOT. Rënia maksimale matet mbi balancën; në floating mund të jetë më e madhe, sepse disa entry mund të jenë të hapura njëkohësisht. Dhjetori* është muaj i paplotë. Rezultatet e backtest-it janë të simuluara dhe nuk garantojnë rezultate në të ardhmen.': 'Profit in % is calculated on the balance at the start of the period. Every test starts with a $1,000 deposit; each robot’s lot size is shown under LOT. Maximum drawdown is measured on the balance; floating drawdown can be larger because several entries can be open at the same time. December* is an incomplete month. Backtest results are simulated and do not guarantee future results.',
    'Periudha': 'Period',
    'Balanca gjatë vitit 2026': 'Balance during 2026',
    'Balanca në 30 ditët e fundit': 'Balance over the last 30 days',
    'Balanca në 90 ditët e fundit': 'Balance over the last 90 days',

    // --- faqja e robotit ---
    '← Të gjithë robotët': '← All robots',
    '20 entry · Versioni i plotë': '20 entries · Full version',
    'Robot për': 'A robot for',
    'XAUUSD (Ari)': 'XAUUSD (Gold)',
    'në MetaTrader 5. Tregton breakout-et e 20 dritareve kohore gjatë ditës, me SL dhe TP fikse dhe hedge për rikuperim.': 'on MetaTrader 5. It trades the breakouts of 20 time windows during the day, with fixed SL and TP and a hedge for recovery.',
    'Shënon range-in': 'Marks the range',
    'Për çdo entry, roboti merr maksimumin dhe minimumin e dritares së vet kohore.': 'For each entry, the robot takes the high and low of its own time window.',
    'Hyn në breakout': 'Enters on the breakout',
    'Urdhra në pritje mbi dhe nën range. Kur çmimi del, urdhri hapet me SL dhe TP fikse.': 'Pending orders above and below the range. When price breaks out, the order opens with fixed SL and TP.',
    'Hedge në kthim': 'Hedge on reversal',
    'Nëse tregtimi i parë mbyllet me SL, hapet një urdhër i kundërt për të rikuperuar lëvizjen.': 'If the first trade closes at SL, an opposite order opens to recover the move.',
    'Ti zgjedh lot-in': 'You choose the lot size',
    'Lot fiks ose % e balancës. Të gjitha parametrat e tjera janë të rregulluara në kod.': 'Fixed lot or % of balance. All other parameters are set in the code.',
    'Për cilin çift': 'Which pair',
    'Çifti': 'Pair',
    'Platforma': 'Platform',
    'Grafiku': 'Chart',
    'Llogaria': 'Account',
    'Duhet hedging': 'Hedging required',
    'Çfarë përfshihet në çmim': 'What the price includes',
    'Skedari i robotit për MT5, me 20 entry aktive': 'The robot file for MT5, with 20 active entries',
    'Udhëzuesi i instalimit hap pas hapi': 'Step-by-step installation guide',
    '[Përditësimet: sa kohë dhe si]': '[Updates: how long and how]',
    '[Numri i llogarive për licencë]': '[Number of accounts per license]',
    'Performanca': 'Performance',
    'MT5 Strategy Tester, 99% real ticks, 01.01–02.12.2026, depozitë $1,000, lot fiks 0.02.': 'MT5 Strategy Tester, 99% real ticks, 01.01–02.12.2026, $1,000 deposit, fixed lot 0.02.',
    'Fitimi neto': 'Net profit',
    'Rënia maks. e balancës': 'Max. balance drawdown',
    'Tregtime': 'Trades',
    'Tregtime fituese': 'Winning trades',
    'Balanca e llogarisë (USD)': 'Account balance (USD)',
    'Rezultate të simuluara, jo nga llogari reale. Disa entry mund të jenë të hapura njëkohësisht, ndaj rënia në floating mund të jetë më e madhe se ajo e balancës.': 'Simulated results, not from a real account. Several entries can be open at the same time, so floating drawdown can be larger than balance drawdown.',
    'Si bëhet instalimi': 'How installation works',
    '1. Kopjo skedarin': '1. Copy the file',
    'Në MT5: File → Open Data Folder → MQL5 → Experts. Vendos skedarin aty.': 'In MT5: File → Open Data Folder → MQL5 → Experts. Put the file there.',
    '2. Rifresko MT5': '2. Refresh MT5',
    'Te Navigator, kliko djathtas te Expert Advisors → Refresh.': 'In Navigator, right-click Expert Advisors → Refresh.',
    '3. Vendose në grafik': '3. Attach it to a chart',
    'Hap XAUUSD në M15, tërhiq robotin mbi grafik dhe aktivizo Algo Trading.': 'Open XAUUSD on M15, drag the robot onto the chart and enable Algo Trading.',
    '4. Zgjidh lot-in': '4. Choose the lot size',
    'Lot fiks ose % rreziku. Mbaje MT5 të ndezur, mundësisht në VPS.': 'Fixed lot or % risk. Keep MT5 running, ideally on a VPS.',
    'Pas pagesës merr email me numrin e porosisë dhe linkun e Telegramit për instalim.': 'After payment you get an email with your order number and the Telegram link for installation.',
    'Paralajmërim rreziku: tregtimi i arit dhe produkteve me levë ka rrezik të lartë dhe mund të çojë në humbjen e të gjithë kapitalit. Rezultatet e backtest-it nuk garantojnë rezultate në të ardhmen. Asgjë në këtë faqe nuk është këshillë financiare. © 2026 1% Albania': 'Risk warning: trading gold and leveraged products carries a high level of risk and may result in the loss of all your capital. Backtest results do not guarantee future results. Nothing on this site is financial advice. © 2026 1% Albania',
    'Balanca nga $1,000 në janar në $15,381 në dhjetor 2026, në rritje çdo muaj': 'Balance from $1,000 in January to $15,381 in December 2026, growing every month',

    // --- pagesa ---
    'ZGJIDH ROBOTIN': 'CHOOSE YOUR ROBOT',
    'FALAS →': 'FREE →',
    'Të dhënat': 'Details',
    'Pagesa': 'Payment',
    'Konfirmimi': 'Confirmation',
    'Të dhënat e tua': 'Your details',
    'I përdorim për konfirmimin e porosisë dhe për instalimin në Telegram.': 'We use them to confirm your order and for the installation on Telegram.',
    'Emri dhe mbiemri': 'Full name',
    'Email': 'Email',
    'Mënyra e pagesës': 'Payment method',
    'Kartë / Apple Pay': 'Card / Apple Pay',
    'Pagesë e sigurt me Whop': 'Secure payment with Whop',
    'Rrjeti Tron · tarifë e ulët': 'Tron network · low fee',
    'Vazhdo te pagesa': 'Continue to payment',
    'Duke regjistruar…': 'Registering…',
    'Duke vazhduar pranon': 'By continuing you accept the',
    'kushtet e shitjes': 'terms of sale',
    'paralajmërimin e rrezikut': 'risk warning',
    'POROSIA': 'ORDER',
    'Skedari i robotit për MT5': 'The robot file for MT5',
    'Totali': 'Total',
    '@përdoruesi': '@username',
    'Plotëso emrin, një email të saktë dhe Telegramin.': 'Enter your name, a valid email and your Telegram.',
    'Kalo te pagesa': 'Go to payment',
    'kartë (Whop)': 'card (Whop)',
    'Shtyp butonin dhe paguaj me kartë. Pagesa konfirmohet automatikisht.': 'Press the button and pay by card. Your payment is confirmed automatically.',
    'Dërgo saktësisht shumën më poshtë te adresa. Pagesa konfirmohet automatikisht.': 'Send exactly the amount below to the address. Your payment is confirmed automatically.',
    'Dërgo USDT te adresa më poshtë, pastaj na dërgo foton (screenshot) e pagesës.': 'Send USDT to the address below, then send us a photo (screenshot) of the payment.',
    'Pasi të paguash, na dërgo foton (screenshot) e pagesës që ta konfirmojmë.': 'After you pay, send us a photo (screenshot) of the payment so we can confirm it.',
    'TELEGRAM': 'TELEGRAM',
    'SHUMA': 'AMOUNT',
    'Pagesa bëhet në faqen e sigurt të Whop (kartë, Apple Pay, Google Pay). Pas pagesës kthehesh këtu vetë.': 'You pay on Whop’s secure page (card, Apple Pay, Google Pay). After paying you are brought back here automatically.',
    'Pas pagesës, porosia konfirmohet automatikisht.': 'After payment, your order is confirmed automatically.',
    'Po presim pagesën në blockchain. Konfirmohet automatikisht brenda 1–2 minutave pasi ta dërgosh.': 'Waiting for your payment on the blockchain. It is confirmed automatically within 1–2 minutes after you send it.',
    'PAGOVE POR NUK PO KONFIRMOHET? DËRGO FOTON': 'PAID BUT NOT CONFIRMED? SEND A PHOTO',
    'PASI TË PAGUASH': 'AFTER YOU PAY',
    'Bashkangjit foton e pagesës': 'Attach a photo of the payment',
    'Screenshot nga portofoli ose banka (JPG, PNG)': 'Screenshot from your wallet or bank (JPG, PNG)',
    'Dërgo foton e pagesës': 'Send payment photo',
    'Duke dërguar…': 'Sending…',
    'Shkruaji supportit në Telegram': 'Message support on Telegram',
    'Zgjidh foton e pagesës': 'Choose the payment photo',
    'DËRGO SAKTËSISHT': 'SEND EXACTLY',
    'TE ADRESA': 'TO THE ADDRESS',
    'Kopjo': 'Copy',
    'U kopjua ✓': 'Copied ✓',
    'Dërgo vetëm': 'Send only',
    'dhe vetëm në rrjetin': 'and only on the',
    '. Një rrjet tjetër = paratë humbasin.': ' network. A different network = the money is lost.',
    'Shuma që arrin duhet të jetë': 'The amount that arrives must be',
    '. Tarifën e rrjetit e paguan dërguesi.': '. The sender pays the network fee.',
    'Në ERC20 tarifat janë më të larta. TRC20 ose BEP20 janë më të lira.': 'ERC20 fees are higher. TRC20 or BEP20 are cheaper.',
    'Kodi QR i adresës': 'QR code of the address',
    'Kliko për të ndryshuar foton': 'Click to change the photo',
    'Parapamja e fotos së pagesës': 'Payment photo preview',
    'Linku i pagesës për këtë mënyrë do të të dërgohet nga supporti në Telegram.': 'Support will send you the payment link for this method on Telegram.',
    'PAGESA U KONFIRMUA ✓': 'PAYMENT CONFIRMED ✓',
    'Pagesa jote u konfirmua. Shkruaji supportit në Telegram me kodin e porosisë dhe të ndihmojmë me instalimin.': 'Your payment is confirmed. Message support on Telegram with your order code and we will help you with the installation.',
    'Po konfirmojmë pagesën tënde, zakonisht zgjat pak sekonda. Kjo faqe përditësohet vetë. Ndërkohë mund t\'i shkruash supportit në Telegram.': 'We are confirming your payment, it usually takes a few seconds. This page updates by itself. Meanwhile you can message support on Telegram.',
    'E morëm foton e pagesës dhe po e verifikojmë. Hap bisedën me supportin në Telegram dhe dërgo kodin e porosisë: aty të konfirmojmë pagesën dhe të ndihmojmë me instalimin.': 'We received the payment photo and are verifying it. Open a chat with support on Telegram and send your order code: we will confirm the payment there and help you with the installation.',
    'KODI': 'CODE',
    'Mesazhi me kodin': 'The message with the code',
    'Zgjidh një foto (JPG ose PNG).': 'Choose a photo (JPG or PNG).',
    'Fotoja është shumë e madhe. Bëj një screenshot dhe provo përsëri.': 'The photo is too large. Take a screenshot and try again.',
    'Bashkangjit foton e pagesës.': 'Attach a photo of the payment.',
    'Dërgimi dështoi. Provo përsëri.': 'Sending failed. Please try again.',

    // --- mesazhet e serverit ---
    'Gabim': 'Error',
    'Të dhëna të pavlefshme': 'Invalid data',
    'Kërkesa u refuzua.': 'Request rejected.',
    'Roboti nuk u gjet': 'Robot not found',
    'Porosia nuk u gjet': 'Order not found',
    'Shumë porosi nga e njëjta lidhje. Provo pas pak, ose na shkruaj në Telegram.': 'Too many orders from the same connection. Try again shortly, or message us on Telegram.',
    'Ke tashmë disa porosi të papaguara. Përfundo njërën prej tyre ose na shkruaj në Telegram.': 'You already have several unpaid orders. Complete one of them or message us on Telegram.',
    'Për USDT pranojmë vetëm rrjetin TRC20.': 'For USDT we only accept the TRC20 network.',
    'Pagesa me kartë nuk është aktive për këtë robot. Zgjidh USDT ose na shkruaj në Telegram.': 'Card payment is not available for this robot. Choose USDT or message us on Telegram.',
    'Dërgo një foto (JPG, PNG ose WEBP).': 'Send a photo (JPG, PNG or WEBP).',
    'Fotoja është shumë e madhe (maks. 4 MB).': 'The photo is too large (max. 4 MB).',
    'Duhet të pranosh kushtet e shërbimit dhe të rimbursimit para pagesës.': 'You must accept the Terms of Service and Refund Policy before payment.',
    'Kushtet e shërbimit janë përditësuar. Rifresko faqen dhe lexoji përsëri.': 'The Terms of Service have been updated. Refresh the page and read them again.',
    'Kushtet e shërbimit & rimbursimit': 'Terms of Service & Refund Policy',
    'AFAT 72-ORËSH PËR RIMBURSIM': '72-HOUR REFUND WINDOW',
    'Afat 72-orësh për rimbursim, shiko kushtet': '72-hour refund window, see the terms',
    'pas instalimit · shiko kushtet': 'after installation · see terms',
    'Kushtet e shërbimit dhe rimbursimit — 1% Albania': 'Terms of Service & Refund Policy — 1% Albania',
    'Hap në skedë të re ↗': 'Open in new tab ↗',
    'Mbyll': 'Close',
    'Printo / PDF': 'Print / PDF',
    'Gjuha e kushteve': 'Terms language',
    'Ke dërguar tashmë disa foto. Na shkruaj në Telegram.': 'You have already sent several photos. Message us on Telegram.',
    'Kjo porosi nuk pranon më foto. Na shkruaj në Telegram.': 'This order no longer accepts photos. Message us on Telegram.',
    'Porosia nuk u regjistrua. Provo përsëri pas pak.': 'The order was not registered. Please try again shortly.',

    // --- falas ---
    'Fillo falas': 'Start free',
    'GG BOT FREE · €0': 'GG BOT FREE · €0',
    'Hap një llogari MT5 te partneri ynë': 'Open an MT5 account with our partner',
    ', na dërgo MT5 ID në Telegram dhe merr GG BOT FREE pa paguar asgjë.': ', send us your MT5 ID on Telegram and get GG BOT FREE without paying anything.',
    'Fillo tani': 'Start now',
    'ÇMIMI': 'PRICE',
    'HAPI 1': 'STEP 1', 'HAPI 2': 'STEP 2', 'HAPI 3': 'STEP 3',
    'Hap llogarinë te FP Trading': 'Open your account at FP Trading',
    'Regjistrohu përmes butonit më poshtë. Gjatë hapjes së llogarisë MT5 zgjidh pikërisht këto cilësime:': 'Sign up with the button below. When opening the MT5 account, choose exactly these settings:',
    'LLOJI I LLOGARISË': 'ACCOUNT TYPE',
    'LEVA (LEVERAGE)': 'LEVERAGE',
    'Hap llogarinë në FP Trading': 'Open an account at FP Trading',
    'Llogaria duhet të hapet përmes këtij butoni që roboti të jepet falas.': 'The account must be opened through this button for the robot to be free.',
    'Na dërgo MT5 ID-në': 'Send us your MT5 ID',
    'Pas regjistrimit FP Trading të dërgon numrin e llogarisë MT5 (Login / ID). Plotëso të dhënat më poshtë: kërkesa vjen direkt te supporti ynë.': 'After you sign up, FP Trading sends you your MT5 account number (Login / ID). Fill in the details below: the request goes straight to our support.',
    'EMRI': 'NAME',
    'EMAIL': 'EMAIL',
    'Dërgo kërkesën': 'Send request',
    'KËRKESA JOTE': 'YOUR REQUEST',
    'Përshëndetje! Hapa llogari Raw Spread 1:500 te FP Trading. Dua GG BOT FREE.': 'Hi! I opened a Raw Spread 1:500 account at FP Trading. I would like GG BOT FREE.',
    'Merr robotin dhe instaloje': 'Get the robot and install it',
    'Pasi verifikojmë llogarinë, të dërgojmë GG BOT FREE në Telegram dhe të ndihmojmë ta vendosësh në MT5, në XAUUSD.': 'Once we verify your account, we send you GG BOT FREE on Telegram and help you set it up in MT5, on XAUUSD.',
    'Do më shumë dritare tregtimi?': 'Want more trading windows?',
    'GG BOT 4, GG BOT 10 dhe GG SCALPER AL përdorin të njëjtin motor me më shumë entry.': 'GG BOT 4, GG BOT 10 and GG SCALPER AL use the same engine with more entries.',
    'Shiko versionet me pagesë': 'See the paid versions',
    'FP Trading është broker i pavarur; llogaria hapet dhe menaxhohet te ata. Tregtimi i arit me levë 1:500 ka rrezik të lartë dhe mund të çojë në humbjen e të gjithë kapitalit. Nuk është këshillë financiare.': 'FP Trading is an independent broker; the account is opened and managed with them. Trading gold with 1:500 leverage carries a high level of risk and may result in the loss of all your capital. This is not financial advice.',
    'p.sh. 12345678': 'e.g. 12345678',
    'Shkruaj MT5 ID-në (numri i llogarisë).': 'Enter your MT5 ID (account number).',
    'Supporti verifikon llogarinë tënde dhe të dërgon GG BOT FREE në Telegram. Shkruaji supportit tani: mesazhi me kodin dhe MT5 ID del gati.': 'Support verifies your account and sends you GG BOT FREE on Telegram. Message support now: the message with your code and MT5 ID is ready.',
    'Shkruaji supportit': 'Message support',
    'Hap Telegramin': 'Open Telegram',
  };

  // fjalë që ndryshojnë sipas faqes (titujt e mëdhenj me fjalë të ndara)
  var PAGE = {
    index: { 'Roboti': 'Our' },
    falas: { 'Roboti': 'Your', 'yt': 'robot,', 'falas,': 'free,', 'në 3 hapa.': 'in 3 steps.' },
  };

  // tekste me pjesë që ndryshojnë (emra, numra, kode)
  var R = [
    [/^POROSIA #(\S+) U REGJISTRUA$/, 'ORDER #$1 REGISTERED'],
    [/^KËRKESA #(\S+) U DËRGUA$/, 'REQUEST #$1 SENT'],
    [/^Faleminderit, (.+)!$/, 'Thank you, $1!'],
    [/^me (.+?)\. (.+)$/, function (m, a, b) { return 'with ' + tr(a) + '. ' + tr(b); }],
    [/^Paguaj (€[\d.,]+) me kartë$/, 'Pay $1 by card'],
    [/^Paguaj (€[\d.,]+)$/, 'Pay $1'],
    [/^Bli (.+)$/, 'Buy $1'],
    [/^Roboti (GG .+?) me logon 1% Albania në gjoks$/, '$1 robot with the 1% Albania logo on its chest'],
    [/^Roboti (GG .+?) me logon 1% Albania$/, '$1 robot with the 1% Albania logo'],
    [/^Roboti (GG .+)$/, '$1 robot'],
    [/^Balanca e (.+) rritet nga (\S+) në (\S+) gjatë (\d+)$/, '$1 balance grows from $2 to $3 during $4'],
    [/^përditësuar (.+)$/, 'updated $1'],
    [/^PËRDITËSUAR (.+)$/, 'UPDATED $1'],
    [/^([\d.]+) fiks$/, '$1 fixed'],
    [/^(\d+) (entry|ENTRY)$/, function (m, n, w) { var one = n === '1'; return n + ' ' + (w === 'ENTRY' ? (one ? 'ENTRY' : 'ENTRIES') : (one ? 'entry' : 'entries')); }],
    [/^del gati, mjafton ta dërgosh\. Nëse nuk del, ngjite kodin vetë(?: te (\S+))?\.$/, function (m, u) { return 'is ready, just send it. If it does not appear, paste the code yourself' + (u ? ' to ' + u : '') + '.'; }],
    [/^Porosia nuk u regjistrua: (.*)$/, function (m, e) { return 'The order was not registered: ' + tr(e); }],
    [/^Kërkesa nuk u dërgua: (.*)$/, function (m, e) { return 'The request was not sent: ' + tr(e); }],
    [/^Pagesa me (.+) nuk është aktive për momentin\. Zgjidh një rrjet tjetër\.$/, 'Payment with $1 is not available right now. Choose another network.'],
    [/^Rrjeti (.+)$/, '$1 network'],
    [/^RRJETI (.+)$/, 'NETWORK $1'],
  ];

  function tr(s) {
    if (!s) return s;
    var k = s.replace(/\s+/g, ' ').trim();
    if (!k) return s;
    var pg = PAGE[page];
    if (pg && Object.prototype.hasOwnProperty.call(pg, k)) return pg[k];
    if (Object.prototype.hasOwnProperty.call(D, k)) return D[k];
    for (var i = 0; i < R.length; i++) {
      if (R[i][0].test(k)) return k.replace(R[i][0], R[i][1]);
    }
    // tekste me ndarës " · ": përkthe secilën pjesë
    if (k.indexOf(' · ') > 0) {
      var parts = k.split(' · '), changed = false;
      for (var j = 0; j < parts.length; j++) { var t = tr(parts[j]); if (t !== parts[j]) { parts[j] = t; changed = true; } }
      if (changed) return parts.join(' · ');
    }
    return s;
  }

  function fixText(node) {
    var d = node.data;
    if (!d || !/[A-Za-zËëÇç]/.test(d)) return;
    var p = node.parentElement;
    if (!p || p.closest('script,style,code,[data-noi18n]')) return;
    var k = d.replace(/\s+/g, ' ').trim();
    var t = tr(k);
    if (t !== k) {
      var lead = d.match(/^\s*/)[0], trail = d.match(/\s*$/)[0];
      var nd = lead + t + trail;
      if (nd !== d) node.data = nd;
    }
  }
  var ATTRS = ['placeholder', 'aria-label', 'alt', 'title'];
  function fixAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute && el.getAttribute(ATTRS[i]);
      if (v && !/\{\{/.test(v)) { var t = tr(v); if (t !== v) el.setAttribute(ATTRS[i], t); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType !== 1) return;
    if (root.closest && root.closest('script,style')) return;
    fixAttrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }

  // --- butonat e gjuhës (flamujt) ---
  function addSwitcher() {
    if (document.getElementById('gg-lang')) return;
    var host = document.querySelector('header > div') || document.querySelector('header');
    var box = document.createElement('div');
    box.id = 'gg-lang';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', lang === 'en' ? 'Language' : 'Gjuha');
    box.setAttribute('data-noi18n', '');
    box.style.cssText = 'display:inline-flex;gap:4px;align-items:center;padding:3px;border-radius:999px;background:#F6F9FE;border:1px solid #DCE5F3;flex-shrink:0';
    [['en', 'img/flag-us.svg', 'English'], ['sq', 'img/flag-al.svg', 'Shqip']].forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.title = o[2];
      b.setAttribute('aria-label', o[2]);
      b.setAttribute('aria-pressed', lang === o[0] ? 'true' : 'false');
      var on = lang === o[0];
      b.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:999px;cursor:pointer;font:600 11px Inter,system-ui,sans-serif;letter-spacing:.5px;transition:background .2s,border-color .2s;' +
        (on ? 'background:#EEF3FC;color:#0A1F44;border:1px solid #C5D3EA' : 'background:transparent;color:#566684;border:1px solid transparent');
      var img = document.createElement('img');
      img.src = '/' + o[1];
      img.alt = '';
      img.width = 18; img.height = 13;
      img.style.cssText = 'display:block;width:18px;height:13px;border-radius:2px;object-fit:cover;box-shadow:0 0 0 1px #0006';
      b.appendChild(img);
      var t = document.createElement('span'); t.className = 'gg-lang-t'; t.textContent = o[0] === 'en' ? 'EN' : 'SQ'; b.appendChild(t);
      b.addEventListener('click', function () {
        if (lang === o[0]) return;
        try { localStorage.setItem(KEY, o[0]); } catch (e) {}
        location.reload();
      });
      box.appendChild(b);
    });
    if (host) host.appendChild(box);
    else { box.style.position = 'fixed'; box.style.top = '12px'; box.style.right = '12px'; box.style.zIndex = '50'; document.body.appendChild(box); }
    if (host) addCompactSwitcher(host, box);
  }

  // --- në telefon: një zgjedhës kompakt (gjuha aktuale ▾) në vend të dy flamujve ---
  function addCompactSwitcher(host, flags) {
    if (document.getElementById('gg-lang-m')) return;
    var opts = [['en', 'img/flag-us.svg', 'English', 'EN'], ['sq', 'img/flag-al.svg', 'Shqip', 'SQ']];
    var cur = opts[lang === 'en' ? 0 : 1];
    var st = document.createElement('style');
    st.textContent = '#gg-lang-m{display:none;position:relative;flex-shrink:0}' +
      '#gg-lang-m > button{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 6px;border:0;background:transparent;color:#0A1F44;font:600 13px Inter,system-ui,sans-serif;letter-spacing:.4px;cursor:pointer;border-radius:12px}' +
      '#gg-lang-m > button:focus-visible{outline:2px solid #1E5EFF;outline-offset:2px}' +
      '#gg-lang-m img{display:block;width:20px;height:14px;border-radius:3px;object-fit:cover;box-shadow:0 0 0 1px #0A1F4422}' +
      '#gg-lang-m .chev{width:7px;height:7px;border-right:1.6px solid #566684;border-bottom:1.6px solid #566684;transform:rotate(45deg) translate(-1px,-1px);transition:transform .2s}' +
      '#gg-lang-m[data-open] .chev{transform:rotate(-135deg) translate(-1px,-1px)}' +
      '#gg-lang-m ul{position:absolute;right:0;top:calc(100% + 6px);z-index:50;min-width:150px;margin:0;padding:6px;list-style:none;border-radius:16px;background:#FFFFFF;box-shadow:0 18px 50px -18px #0A1F4466,0 0 0 1px #0A1F440F;display:none}' +
      '#gg-lang-m[data-open] ul{display:block}' +
      '#gg-lang-m li button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:12px;background:transparent;color:#0A1F44;font:500 15px Inter,system-ui,sans-serif;cursor:pointer;text-align:left}' +
      '#gg-lang-m li button[aria-current="true"]{background:#EEF3FC;font-weight:600}' +
      '@media (max-width:640px){#gg-lang{display:none!important}#gg-lang-m{display:inline-flex}}';
    document.head.appendChild(st);
    var wrap = document.createElement('div');
    wrap.id = 'gg-lang-m'; wrap.setAttribute('data-noi18n', '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', (lang === 'en' ? 'Language: ' : 'Gjuha: ') + cur[2]);
    btn.innerHTML = '<img src="/' + cur[1] + '" alt="" width="20" height="14"><span>' + cur[3] + '</span><span class="chev" aria-hidden="true"></span>';
    var ul = document.createElement('ul');
    opts.forEach(function (o) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-current', o[0] === lang ? 'true' : 'false');
      b.innerHTML = '<img src="/' + o[1] + '" alt="" width="20" height="14"><span>' + o[2] + '</span>';
      b.addEventListener('click', function () {
        if (lang === o[0]) { close(); return; }
        try { localStorage.setItem(KEY, o[0]); } catch (e) {}
        location.reload();
      });
      li.appendChild(b); ul.appendChild(li);
    });
    function close() { wrap.removeAttribute('data-open'); btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (wrap.hasAttribute('data-open')) close(); else { wrap.setAttribute('data-open', ''); btn.setAttribute('aria-expanded', 'true'); }
    });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    wrap.appendChild(btn); wrap.appendChild(ul);
    host.insertBefore(wrap, flags);
  }

  function start() {
    addSwitcher();
    if (lang !== 'en') {
      var ts = document.querySelector('meta[name="title-sq"]');
      if (ts && ts.content) document.title = ts.content;
      return;
    }
    document.title = tr(document.title);
    var md = document.querySelector('meta[name=description]');
    if (md) md.content = tr(md.content);
    walk(document.body);
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') fixText(m.target);
        else if (m.type === 'attributes') fixAttrs(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  window.GG_T = tr;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
