# 1% Albania — Website + Paneli i administrimit

Një projekt i vetëm. Vendoset online me një hosting dhe një domain.

| Adresa | Çfarë është |
|---|---|
| `/` | Faqja kryesore (robotët) |
| `/rezultatet` | Krahasimi i rezultateve |
| `/robot` | Faqja e GG SCALPER AL |
| `/pagesa` | Blerja: formulari regjistron porosinë në panel, pastaj hap linkun e pagesës (POK ose kripto) |
| `/falas` | GG BOT FREE: klienti dërgon MT5 ID-në dhe kërkesa del në panel si "Pa verifikuar" |
| `/admin` | **Paneli** (vetëm me email + fjalëkalim) |

Faqja publike ndodhet te dosja `public/`.
- Çmimet e faqes së pagesës merren automatikisht nga paneli (**Robotët**).
- Linket e pagesës merren gjithashtu nga paneli (**Robotët → Linku i pagesës POK / kripto**).
- Linku i Telegramit: derisa të aktivizohet boti, vendose në fund të `public/pagesa.html` dhe `public/falas.html`, te `mountDC(Component, {"telegramLink": "#"})`.

## Çfarë ka tani
- **Hyrje me fjalëkalim**, me dy role:
  - **Owner:** sheh dhe ndryshon gjithçka.
  - **Support:** sheh dhe menaxhon vetëm porositë.
- **Përmbledhja:**
  - shitjet sot dhe këtë muaj;
  - sa është arkëtuar (muaji dhe gjithsej);
  - roboti më i shitur;
  - pagesat në pritje dhe instalimet e hapura;
  - grafiku i 30 ditëve dhe shitjet sipas robotit.
- **Porositë:**
  - kërkim (emër, email, Telegram, nr. porosie, MT5 ID) dhe filtra;
  - butonat "Shëno paguar", "Nis instalimin" dhe "Shëno instaluar";
  - caktimi i supportit, shënimet dhe historiku i plotë i çdo porosie;
  - porosi me dorë (p.sh. kur paguan direkt në POK).
- **Robotët** (owner): emri, entry, çifti, çmimi, linku POK, linku kripto, foto, aktiv ose jo, dhe shtimi i robotëve të rinj.
- **Rezultatet** (owner): 30 ditë / 90 ditë / viti, të shënuara si Real, Demo ose Backtest, me datat dhe linkun e verifikimit.
- **Cilësimet** (owner): adresat e portofoleve USDT (TRC20 / ERC20 / BEP20) dhe kursi EUR → USDT. Rrjetet pa adresë nuk shfaqen te faqja e pagesës.
- **Ekipi** (owner): shton llogari supporti, i çaktivizon dhe u ndryshon fjalëkalimin.
- **API për faqen publike:**
  - `POST /api/orders` krijon porosinë kur klienti shtyp "Vazhdo te pagesa". Kthen numrin e porosisë dhe linkun e pagesës.
  - `GET /api/public/results` kthen robotët, çmimet dhe rezultatet për faqen.

## Faza 2 (e radhës)
- **Boti i Telegramit:** lidh klientin me porosinë dhe hap temë në grupin e supportit. Vendi: `app/api/telegram/webhook`.
- **NOWPayments:** kripto konfirmohet automatikisht. Vendi: `app/api/webhooks/nowpayments`.
- **Email automatik** me numrin e porosisë dhe linkun e Telegramit.
- **Faqja kryesore dhe faqja e rezultateve:** t'i lexojnë çmimet dhe rezultatet nga paneli. Tani janë të shkruara në HTML.
- **POK:** nëse ofrojnë API ose njoftim automatik, edhe pagesat POK konfirmohen vetë.

## Si ta provosh në kompjuter
Duhet Node.js 20 ose më i ri.
```bash
npm install
cp .env.example .env        # pastaj ndrysho SESSION_SECRET dhe fjalëkalimin e owner-it
npm run db:seed -- --demo   # krijon owner-in, robotët, rezultatet + porosi SHEMBULL
npm run dev                 # faqja: http://localhost:3000  ·  paneli: http://localhost:3000/admin
```
- Lokalisht databaza ruhet në dosjen `.data/`, pa nevojë për server.
- Porositë shembull fshihen nga paneli: **Porositë → "Fshi shembujt"**.

## Si ta vendosësh online (Vercel + Supabase)
1. **GitHub:** krijo repo privat dhe ngarko të gjithë skedarët e kësaj dosjeje.
2. **Supabase:**
   - krijo projekt (rajoni Frankfurt);
   - te **Connect** kopjo linkun "Transaction pooler" dhe zëvendëso `[YOUR-PASSWORD]`.
3. **Vercel:** te **Add New → Project** importo repo-n dhe vendos këto Environment Variables:
   - `DATABASE_URL`: linku i Supabase.
   - `SESSION_SECRET`: 64 shkronja/numra të rastësishëm.
   - `SETUP_TOKEN`: një kod i gjatë që e zgjedh ti.
   - `APP_TZ`: `Europe/Tirane`.
   - `PUBLIC_ORDER_ORIGINS`: `*`.
   
   Pastaj shtyp **Deploy**.
4. **Konfigurimi i parë:** hap `https://ADRESA-JOTE/setup?token=SETUP_TOKEN`. Krijon llogarinë owner, robotët dhe rezultatet, dhe të fut në panel. Faqja mbyllet vetë pas përdorimit të parë.
5. **Domain-i:** Vercel → Settings → Domains → shto domain-in dhe ndiq udhëzimet për DNS.

## Siguria
- Ndrysho `SESSION_SECRET` dhe fjalëkalimin e owner-it para se ta publikosh.
- Paneli nuk shfaqet në Google (`noindex`), dhe çdo faqe `/admin` kërkon hyrje.
- Mos e ngarko kurrë skedarin `.env` në GitHub. Ai përjashtohet automatikisht nga `.gitignore`.
